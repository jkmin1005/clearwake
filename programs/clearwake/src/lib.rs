//! Devnet program: MRV oracle, equipment pool, distribution gate, and the
//! Token-2022 transfer hook. One program keeps the rent inside 5 SOL.
//! Aggregation is `clearwake_math`, the same code `cargo test` runs.

use anchor_lang::prelude::*;
use anchor_lang::solana_program::{
    instruction::{AccountMeta, Instruction},
    program::{invoke, invoke_signed},
    program_error::ProgramError,
};
use clearwake_math::{aggregate, Observation, Publisher, Status};
use spl_tlv_account_resolution::{
    account::ExtraAccountMeta,
    seeds::Seed,
    state::ExtraAccountMetaList,
};
use spl_transfer_hook_interface::instruction::ExecuteInstruction;

declare_id!("HfRKCQY9caGewSijtktQtxYUefDWXUMkYx9ExAnGCE9w");

const HOOK_EXECUTE: [u8; 8] = [0x69, 0x25, 0x65, 0xc5, 0x4b, 0xfb, 0x66, 0x1a];

#[cfg(feature = "bpf-entry")]
anchor_lang::solana_program::entrypoint!(process_instruction);

pub fn process_instruction<'a>(
    program_id: &Pubkey,
    accounts: &'a [AccountInfo<'a>],
    data: &[u8],
) -> anchor_lang::solana_program::entrypoint::ProgramResult {
    if data.len() >= 8 && data[..8] == HOOK_EXECUTE {
        return process_hook(program_id, accounts);
    }
    entry(program_id, accounts, data)
}

fn process_hook(program_id: &Pubkey, accounts: &[AccountInfo]) -> anchor_lang::solana_program::entrypoint::ProgramResult {
    if accounts.len() < 6 {
        return Err(ProgramError::NotEnoughAccountKeys);
    }
    let destination = &accounts[2];
    let owner = {
        let data = destination.try_borrow_data()?;
        if data.len() < 64 {
            return Err(ProgramError::InvalidAccountData);
        }
        Pubkey::new_from_array(data[32..64].try_into().unwrap())
    };
    let (expected, _) = Pubkey::find_program_address(&[b"allow", owner.as_ref()], program_id);
    let Some(allow) = accounts.iter().find(|account| account.key == &expected) else {
        return Err(ProgramError::InvalidAccountData);
    };
    if allow.owner != program_id {
        return Err(ProgramError::InvalidAccountData);
    }
    let data = allow.try_borrow_data()?;
    if data.len() < 41 || data[40] != 1 {
        return Err(ProgramError::InvalidAccountData);
    }
    let wallet = Pubkey::new_from_array(data[8..40].try_into().unwrap());
    if wallet != owner {
        return Err(ProgramError::InvalidAccountData);
    }
    Ok(())
}

#[program]
pub mod clearwake {
    use super::*;

    pub fn init_state(
        ctx: Context<InitState>,
        id: u8,
        publishers: [Pubkey; 4],
        price_usdc_per_share: u64,
        raise_usdc: u64,
    ) -> Result<()> {
        require!(id < 3, ClearwakeError::BadPublisher);
        require!(price_usdc_per_share > 0, ClearwakeError::Empty);
        require!(raise_usdc > 0, ClearwakeError::Empty);
        let state = &mut ctx.accounts.state;
        state.authority = ctx.accounts.authority.key();
        state.publishers = publishers;
        state.usdc_mint = ctx.accounts.usdc_mint.key();
        state.share_mint = ctx.accounts.share_mint.key();
        state.vault = ctx.accounts.vault.key();
        state.price_usdc_per_share = price_usdc_per_share;
        state.paused = false;
        state.deposits = 0;
        state.shares_minted = 0;
        state.bump = ctx.bumps.state;
        state.raise_usdc = raise_usdc;
        state.monthly_lease = monthly_lease(raise_usdc)?;
        state.id = id;
        Ok(())
    }

    pub fn init_report(ctx: Context<InitReport>, id: u8, period: u32) -> Result<()> {
        let report = &mut ctx.accounts.report;
        report.period = period;
        report.bump = ctx.bumps.report;
        report.count = 0;
        report.status = 0;
        report.paused = true;
        report.pool_id = id;
        Ok(())
    }

    pub fn submit(ctx: Context<WriteReport>, id: u8, index: u8, value: f64) -> Result<()> {
        require!(ctx.accounts.state.id == id, ClearwakeError::BadPublisher);
        require!(ctx.accounts.report.pool_id == id, ClearwakeError::BadPublisher);
        require!(index < 4, ClearwakeError::BadPublisher);
        require!(value.is_finite(), ClearwakeError::BadValue);
        require_keys_eq!(
            ctx.accounts.signer.key(),
            ctx.accounts.state.publishers[index as usize],
            ClearwakeError::BadPublisher
        );
        let report = &mut ctx.accounts.report;
        let slot = index as usize;
        require!(report.filled[slot] == 0, ClearwakeError::Duplicate);
        report.filled[slot] = 1;
        report.values[slot] = value;
        report.baseline[slot] = value;
        report.count = report.count.saturating_add(1);
        recompute(report, &mut ctx.accounts.state);
        Ok(())
    }

    pub fn revise(ctx: Context<WriteReport>, id: u8, index: u8, value: f64) -> Result<()> {
        require!(ctx.accounts.state.id == id, ClearwakeError::BadPublisher);
        require!(ctx.accounts.report.pool_id == id, ClearwakeError::BadPublisher);
        require!(index < 4, ClearwakeError::BadPublisher);
        require!(value.is_finite(), ClearwakeError::BadValue);
        require_keys_eq!(
            ctx.accounts.signer.key(),
            ctx.accounts.state.publishers[index as usize],
            ClearwakeError::BadPublisher
        );
        let report = &mut ctx.accounts.report;
        require!(report.filled[index as usize] == 1, ClearwakeError::Missing);
        report.values[index as usize] = value;
        recompute(report, &mut ctx.accounts.state);
        Ok(())
    }

    pub fn reset(ctx: Context<WriteReport>, id: u8) -> Result<()> {
        require!(ctx.accounts.state.id == id, ClearwakeError::BadPublisher);
        require!(ctx.accounts.report.pool_id == id, ClearwakeError::BadPublisher);
        let signer = ctx.accounts.signer.key();
        require!(
            signer == ctx.accounts.state.authority || signer == ctx.accounts.state.publishers[0],
            ClearwakeError::BadPublisher
        );
        let report = &mut ctx.accounts.report;
        for slot in 0..4 {
            if report.filled[slot] == 1 {
                report.values[slot] = report.baseline[slot];
            }
        }
        recompute(report, &mut ctx.accounts.state);
        Ok(())
    }

    pub fn deposit(ctx: Context<Deposit>, _id: u8, amount: u64) -> Result<()> {
        require!(amount > 0, ClearwakeError::Empty);
        require_keys_eq!(ctx.accounts.vault.key(), ctx.accounts.state.vault, ClearwakeError::BadToken);
        require_keys_eq!(ctx.accounts.share_mint.key(), ctx.accounts.state.share_mint, ClearwakeError::BadToken);
        let share_data = ctx.accounts.investor_share.try_borrow_data()?;
        require!(share_data.len() >= 64, ClearwakeError::BadToken);
        let share_mint = Pubkey::new_from_array(share_data[0..32].try_into().unwrap());
        let share_owner = Pubkey::new_from_array(share_data[32..64].try_into().unwrap());
        drop(share_data);
        require_keys_eq!(share_mint, ctx.accounts.state.share_mint, ClearwakeError::BadToken);
        require_keys_eq!(share_owner, ctx.accounts.investor.key(), ClearwakeError::BadToken);

        let vault_amount = token_amount(&ctx.accounts.vault)?;
        let next = ctx.accounts.state.deposits.checked_add(amount).ok_or(ClearwakeError::Empty)?;
        require!(next <= ctx.accounts.state.raise_usdc, ClearwakeError::Empty);
        require!(vault_amount >= next, ClearwakeError::Unpaid);
        let fee = amount.checked_mul(30).ok_or(ClearwakeError::Empty)? / 10_000;
        let net = amount.checked_sub(fee).ok_or(ClearwakeError::Empty)?;
        let shares = net
            .checked_mul(1_000_000)
            .and_then(|value| value.checked_div(ctx.accounts.state.price_usdc_per_share))
            .ok_or(ClearwakeError::Empty)?;
        require!(shares > 0, ClearwakeError::Empty);
        ctx.accounts.state.deposits = next;
        ctx.accounts.state.shares_minted = ctx.accounts.state.shares_minted.saturating_add(shares);

        let bump = ctx.accounts.state.bump;
        let id = ctx.accounts.state.id;
        let seeds: &[&[u8]] = &[b"pool", &[id], &[bump]];
        mint_shares(
            &ctx.accounts.share_mint,
            &ctx.accounts.investor_share,
            &ctx.accounts.state.to_account_info(),
            &ctx.accounts.token_program,
            shares,
            &[seeds],
        )?;
        Ok(())
    }

    pub fn fund(ctx: Context<Fund>, id: u8, period: u32, carbon: u64) -> Result<()> {
        require!(ctx.accounts.state.id == id, ClearwakeError::BadPublisher);
        require!(ctx.accounts.report.pool_id == id, ClearwakeError::BadPublisher);
        require!(ctx.accounts.report.period == period, ClearwakeError::BadPublisher);
        require!(ctx.accounts.report.status == 1 && !ctx.accounts.report.paused, ClearwakeError::Paused);
        require!(ctx.accounts.state.shares_minted > 0, ClearwakeError::Empty);
        let amount = ctx.accounts.state.monthly_lease.checked_add(carbon).ok_or(ClearwakeError::Empty)?;
        require!(amount > 0, ClearwakeError::Empty);
        require_owned_usdc(&ctx.accounts.dist_vault, ctx.accounts.state.usdc_mint, ctx.accounts.state.key())?;
        token_transfer_user(
            &ctx.accounts.payer_usdc,
            &ctx.accounts.dist_vault,
            &ctx.accounts.authority.to_account_info(),
            &ctx.accounts.token_program,
            amount,
        )?;
        let month = &mut ctx.accounts.month;
        month.pool_id = id;
        month.period = period;
        month.total = amount;
        month.shares = ctx.accounts.state.shares_minted;
        month.claimed = 0;
        month.lease = ctx.accounts.state.monthly_lease;
        month.carbon = carbon;
        month.bump = ctx.bumps.month;
        Ok(())
    }

    pub fn claim(ctx: Context<Claim>, id: u8, period: u32) -> Result<()> {
        require!(ctx.accounts.state.id == id, ClearwakeError::BadPublisher);
        require!(ctx.accounts.month.pool_id == id && ctx.accounts.month.period == period, ClearwakeError::BadPublisher);
        require_owned_usdc(&ctx.accounts.dist_vault, ctx.accounts.state.usdc_mint, ctx.accounts.state.key())?;
        let share_data = ctx.accounts.investor_share.try_borrow_data()?;
        require!(share_data.len() >= 72, ClearwakeError::BadToken);
        let share_mint = Pubkey::new_from_array(share_data[0..32].try_into().unwrap());
        let share_owner = Pubkey::new_from_array(share_data[32..64].try_into().unwrap());
        let balance = u64::from_le_bytes(share_data[64..72].try_into().unwrap());
        drop(share_data);
        require_keys_eq!(share_mint, ctx.accounts.state.share_mint, ClearwakeError::BadToken);
        require_keys_eq!(share_owner, ctx.accounts.investor.key(), ClearwakeError::BadToken);
        require!(balance > 0, ClearwakeError::Empty);
        let owed = (ctx.accounts.month.total as u128)
            .checked_mul(balance as u128)
            .ok_or(ClearwakeError::Empty)?
            / (ctx.accounts.month.shares as u128);
        let owed = u64::try_from(owed).map_err(|_| error!(ClearwakeError::Empty))?;
        require!(owed > 0, ClearwakeError::Empty);
        let next = ctx.accounts.month.claimed.checked_add(owed).ok_or(ClearwakeError::Empty)?;
        require!(next <= ctx.accounts.month.total, ClearwakeError::Empty);
        let bump = ctx.accounts.state.bump;
        let seeds: &[&[u8]] = &[b"pool", &[id], &[bump]];
        token_transfer(
            &ctx.accounts.dist_vault,
            &ctx.accounts.investor_usdc,
            &ctx.accounts.state.to_account_info(),
            &ctx.accounts.token_program,
            owed,
            &[seeds],
        )?;
        ctx.accounts.month.claimed = next;
        ctx.accounts.mark.amount = owed;
        Ok(())
    }

    pub fn allow(ctx: Context<Allow>, _id: u8, wallet: Pubkey) -> Result<()> {
        ctx.accounts.entry.wallet = wallet;
        ctx.accounts.entry.allowed = true;
        ctx.accounts.entry.bump = ctx.bumps.entry;
        Ok(())
    }

    pub fn init_metas(ctx: Context<InitMetas>, _id: u8) -> Result<()> {
        let meta = ExtraAccountMeta::new_with_seeds(
            &[
                Seed::Literal { bytes: b"allow".to_vec() },
                Seed::AccountData { account_index: 2, data_index: 32, length: 32 },
            ],
            false,
            false,
        )
        .map_err(|_| error!(ClearwakeError::Meta))?;
        let info = ctx.accounts.extra_metas.to_account_info();
        let mut data = info.try_borrow_mut_data()?;
        ExtraAccountMetaList::init::<ExecuteInstruction>(&mut data, &[meta])
            .map_err(|_| error!(ClearwakeError::Meta))?;
        Ok(())
    }
}

fn recompute(report: &mut Report, _state: &mut State) {
    let publishers = [Publisher::Onboard, Publisher::Ais, Publisher::Verifier, Publisher::ShipData];
    let mut observations = Vec::new();
    for (index, publisher) in publishers.iter().enumerate() {
        if report.filled[index] == 1 {
            observations.push(Observation { publisher: *publisher, value: report.values[index] });
        }
    }
    let result = aggregate(&observations);
    report.status = match result.status {
        Status::Pending => 0,
        Status::Verified => 1,
        Status::Hold => 2,
    };
    report.paused = result.status != Status::Verified;
    report.median = result.median;
    report.ci_low = result.ci_low;
    report.ci_high = result.ci_high;
    let mut bits = 0u8;
    for publisher in result.outliers {
        bits |= 1 << (publisher as u8);
    }
    report.outlier_bits = bits;
    report.injected = (0..4).any(|index| report.filled[index] == 1 && report.values[index] != report.baseline[index]);
}

fn monthly_lease(raise: u64) -> Result<u64> {
    raise
        .checked_mul(4033)
        .and_then(|value| value.checked_div(100_000))
        .and_then(|value| value.checked_div(12))
        .ok_or(error!(ClearwakeError::Empty))
}

fn require_owned_usdc(account: &AccountInfo, mint_key: Pubkey, owner_key: Pubkey) -> Result<()> {
    let data = account.try_borrow_data()?;
    require!(data.len() >= 64, ClearwakeError::BadToken);
    let mint = Pubkey::new_from_array(data[0..32].try_into().unwrap());
    let owner = Pubkey::new_from_array(data[32..64].try_into().unwrap());
    require_keys_eq!(mint, mint_key, ClearwakeError::BadToken);
    require_keys_eq!(owner, owner_key, ClearwakeError::BadToken);
    Ok(())
}

fn token_amount(account: &AccountInfo) -> Result<u64> {
    let data = account.try_borrow_data()?;
    require!(data.len() >= 72, ClearwakeError::BadToken);
    Ok(u64::from_le_bytes(data[64..72].try_into().unwrap()))
}

fn mint_shares<'a>(
    mint: &AccountInfo<'a>,
    destination: &AccountInfo<'a>,
    authority: &AccountInfo<'a>,
    token_program: &AccountInfo<'a>,
    amount: u64,
    seeds: &[&[&[u8]]],
) -> Result<()> {
    let mut data = vec![7u8];
    data.extend_from_slice(&amount.to_le_bytes());
    cpi_token(mint, destination, authority, token_program, data, seeds)
}

fn token_transfer_user<'a>(
    source: &AccountInfo<'a>,
    destination: &AccountInfo<'a>,
    authority: &AccountInfo<'a>,
    token_program: &AccountInfo<'a>,
    amount: u64,
) -> Result<()> {
    let mut data = vec![3u8];
    data.extend_from_slice(&amount.to_le_bytes());
    let ix = Instruction {
        program_id: *token_program.key,
        accounts: vec![
            AccountMeta::new(*source.key, false),
            AccountMeta::new(*destination.key, false),
            AccountMeta::new_readonly(*authority.key, true),
        ],
        data,
    };
    invoke(&ix, &[source.clone(), destination.clone(), authority.clone()])?;
    Ok(())
}

fn token_transfer<'a>(
    source: &AccountInfo<'a>,
    destination: &AccountInfo<'a>,
    authority: &AccountInfo<'a>,
    token_program: &AccountInfo<'a>,
    amount: u64,
    seeds: &[&[&[u8]]],
) -> Result<()> {
    let mut data = vec![3u8];
    data.extend_from_slice(&amount.to_le_bytes());
    cpi_token(source, destination, authority, token_program, data, seeds)
}

fn cpi_token<'a>(
    first: &AccountInfo<'a>,
    second: &AccountInfo<'a>,
    authority: &AccountInfo<'a>,
    token_program: &AccountInfo<'a>,
    data: Vec<u8>,
    seeds: &[&[&[u8]]],
) -> Result<()> {
    let ix = Instruction {
        program_id: *token_program.key,
        accounts: vec![
            AccountMeta::new(*first.key, false),
            AccountMeta::new(*second.key, false),
            AccountMeta::new_readonly(*authority.key, true),
        ],
        data,
    };
    invoke_signed(&ix, &[first.clone(), second.clone(), authority.clone()], seeds)?;
    Ok(())
}

#[account]
pub struct State {
    pub authority: Pubkey,
    pub publishers: [Pubkey; 4],
    pub usdc_mint: Pubkey,
    pub share_mint: Pubkey,
    pub vault: Pubkey,
    pub price_usdc_per_share: u64,
    pub paused: bool,
    pub deposits: u64,
    pub shares_minted: u64,
    pub bump: u8,
    pub raise_usdc: u64,
    pub monthly_lease: u64,
    pub id: u8,
}

#[account]
pub struct Report {
    pub period: u32,
    pub values: [f64; 4],
    pub baseline: [f64; 4],
    pub filled: [u8; 4],
    pub count: u8,
    pub status: u8,
    pub paused: bool,
    pub median: f64,
    pub ci_low: f64,
    pub ci_high: f64,
    pub outlier_bits: u8,
    pub injected: bool,
    pub bump: u8,
    pub pool_id: u8,
}

#[account]
pub struct Month {
    pub pool_id: u8,
    pub period: u32,
    pub total: u64,
    pub shares: u64,
    pub claimed: u64,
    pub lease: u64,
    pub carbon: u64,
    pub bump: u8,
}

#[account]
pub struct ClaimMark {
    pub amount: u64,
}

#[account]
pub struct AllowEntry {
    pub wallet: Pubkey,
    pub allowed: bool,
    pub bump: u8,
}

#[derive(Accounts)]
#[instruction(id: u8)]
pub struct InitState<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(init, payer = authority, space = 320, seeds = [b"pool".as_ref(), &[id]], bump)]
    pub state: Account<'info, State>,
    /// CHECK: mock USDC mint created by the initializer.
    pub usdc_mint: UncheckedAccount<'info>,
    /// CHECK: Token-2022 share mint whose transfer hook is this program.
    pub share_mint: UncheckedAccount<'info>,
    /// CHECK: USDC vault owned by the state PDA.
    pub vault: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(id: u8, period: u32)]
pub struct InitReport<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(seeds = [b"pool".as_ref(), &[id]], bump = state.bump, has_one = authority)]
    pub state: Account<'info, State>,
    #[account(
        init,
        payer = authority,
        space = 128,
        seeds = [b"report".as_ref(), &[id], period.to_le_bytes().as_ref()],
        bump
    )]
    pub report: Account<'info, Report>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(id: u8)]
pub struct WriteReport<'info> {
    pub signer: Signer<'info>,
    #[account(mut, seeds = [b"pool".as_ref(), &[id]], bump = state.bump)]
    pub state: Account<'info, State>,
    #[account(mut, seeds = [b"report".as_ref(), &[id], report.period.to_le_bytes().as_ref()], bump = report.bump)]
    pub report: Account<'info, Report>,
}

#[derive(Accounts)]
#[instruction(id: u8)]
pub struct Deposit<'info> {
    pub investor: Signer<'info>,
    #[account(mut, seeds = [b"pool".as_ref(), &[id]], bump = state.bump)]
    pub state: Account<'info, State>,
    /// CHECK: USDC vault. The investor transfers into it in the same transaction.
    pub vault: UncheckedAccount<'info>,
    /// CHECK: share mint. Authority is the state PDA.
    #[account(mut)]
    pub share_mint: UncheckedAccount<'info>,
    /// CHECK: investor's pool-token account.
    #[account(mut)]
    pub investor_share: UncheckedAccount<'info>,
    /// CHECK: Token-2022 program.
    pub token_program: UncheckedAccount<'info>,
}

#[derive(Accounts)]
#[instruction(id: u8, period: u32)]
pub struct Fund<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(seeds = [b"pool".as_ref(), &[id]], bump = state.bump, has_one = authority)]
    pub state: Account<'info, State>,
    #[account(seeds = [b"report".as_ref(), &[id], period.to_le_bytes().as_ref()], bump = report.bump)]
    pub report: Account<'info, Report>,
    #[account(
        init,
        payer = authority,
        space = 80,
        seeds = [b"month".as_ref(), &[id], period.to_le_bytes().as_ref()],
        bump
    )]
    pub month: Account<'info, Month>,
    /// CHECK: authority's mock-USDC account.
    #[account(mut)]
    pub payer_usdc: UncheckedAccount<'info>,
    /// CHECK: payout account owned by the pool.
    #[account(mut)]
    pub dist_vault: UncheckedAccount<'info>,
    /// CHECK: legacy token program.
    pub token_program: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(id: u8, period: u32)]
pub struct Claim<'info> {
    #[account(mut)]
    pub investor: Signer<'info>,
    #[account(seeds = [b"pool".as_ref(), &[id]], bump = state.bump)]
    pub state: Account<'info, State>,
    #[account(mut, seeds = [b"month".as_ref(), &[id], period.to_le_bytes().as_ref()], bump = month.bump)]
    pub month: Account<'info, Month>,
    #[account(
        init,
        payer = investor,
        space = 24,
        seeds = [b"claim".as_ref(), month.key().as_ref(), investor.key().as_ref()],
        bump
    )]
    pub mark: Account<'info, ClaimMark>,
    /// CHECK: investor's pool certificates.
    pub investor_share: UncheckedAccount<'info>,
    /// CHECK: investor's mock-USDC account.
    #[account(mut)]
    pub investor_usdc: UncheckedAccount<'info>,
    /// CHECK: payout account owned by the pool.
    #[account(mut)]
    pub dist_vault: UncheckedAccount<'info>,
    /// CHECK: legacy token program.
    pub token_program: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(id: u8, wallet: Pubkey)]
pub struct Allow<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(seeds = [b"pool".as_ref(), &[id]], bump = state.bump, has_one = authority)]
    pub state: Account<'info, State>,
    #[account(
        init,
        payer = authority,
        space = 42,
        seeds = [b"allow".as_ref(), wallet.as_ref()],
        bump
    )]
    pub entry: Account<'info, AllowEntry>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(id: u8)]
pub struct InitMetas<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(seeds = [b"pool".as_ref(), &[id]], bump = state.bump, has_one = authority)]
    pub state: Account<'info, State>,
    /// CHECK: share mint, used only as a seed.
    pub share_mint: UncheckedAccount<'info>,
    #[account(
        init,
        payer = authority,
        space = 256,
        seeds = [b"extra-account-metas".as_ref(), share_mint.key().as_ref()],
        bump
    )]
    /// CHECK: raw TLV written by the transfer-hook interface. No Anchor discriminator.
    pub extra_metas: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[error_code]
pub enum ClearwakeError {
    BadPublisher,
    BadValue,
    Duplicate,
    Missing,
    Empty,
    Paused,
    BadToken,
    Unpaid,
    Meta,
}
