//! Token-2022 transfer hook. A transfer succeeds only when the recipient
//! wallet is on the KYC list. Deploy with the pool mint's transfer-hook
//! extension pointed at this program.

use anchor_lang::prelude::*;

declare_id!("6n4cRsSvscLsXtRKJicAQBe3WBTzhVM6sL3NdEtQ5vx");

#[program]
pub mod kyc_hook {
    use super::*;

    pub fn init_list(ctx: Context<InitList>) -> Result<()> {
        ctx.accounts.list.authority = ctx.accounts.authority.key();
        ctx.accounts.list.bump = ctx.bumps.list;
        Ok(())
    }

    pub fn allow(ctx: Context<Allow>, wallet: Pubkey) -> Result<()> {
        ctx.accounts.entry.wallet = wallet;
        ctx.accounts.entry.allowed = true;
        ctx.accounts.entry.bump = ctx.bumps.entry;
        Ok(())
    }

    /// Called by Token-2022 on every transfer. `destination_owner` is the
    /// wallet that would receive the pool tokens.
    pub fn execute(ctx: Context<Execute>, _amount: u64) -> Result<()> {
        require!(ctx.accounts.entry.allowed, HookError::NotAllowed);
        require_keys_eq!(ctx.accounts.entry.wallet, ctx.accounts.destination_owner.key(), HookError::NotAllowed);
        Ok(())
    }
}

#[account]
pub struct AllowList {
    pub authority: Pubkey,
    pub bump: u8,
}

#[account]
pub struct AllowEntry {
    pub wallet: Pubkey,
    pub allowed: bool,
    pub bump: u8,
}

#[derive(Accounts)]
pub struct InitList<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(init, payer = authority, space = 8 + 32 + 1, seeds = [b"kyc"], bump)]
    pub list: Account<'info, AllowList>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(wallet: Pubkey)]
pub struct Allow<'info> {
    pub authority: Signer<'info>,
    #[account(seeds = [b"kyc"], bump = list.bump, has_one = authority)]
    pub list: Account<'info, AllowList>,
    #[account(
        init,
        payer = authority,
        space = 8 + 32 + 1 + 1,
        seeds = [b"kyc-entry", wallet.as_ref()],
        bump
    )]
    pub entry: Account<'info, AllowEntry>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Execute<'info> {
    /// CHECK: the wallet receiving the pool tokens.
    pub destination_owner: UncheckedAccount<'info>,
    #[account(seeds = [b"kyc-entry", destination_owner.key().as_ref()], bump = entry.bump)]
    pub entry: Account<'info, AllowEntry>,
}

#[error_code]
pub enum HookError {
    NotAllowed,
}
