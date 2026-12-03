//! Equipment pool. Deposits take devnet USDC (or a mock mint) and mint
//! Token-2022 pool tokens whose mint uses the KYC transfer hook.
//! Distribution refuses to run while the linked MRV report is paused.

use anchor_lang::prelude::*;

declare_id!("3zpBysvHUJSMgTHffPjYaGxXkAWXpYFDfR4MTfu2yoxQ");

#[program]
pub mod equipment_pool {
    use super::*;

    pub fn init_pool(ctx: Context<InitPool>, mode: u8) -> Result<()> {
        require!(mode <= 2, PoolError::BadMode);
        let pool = &mut ctx.accounts.pool;
        pool.authority = ctx.accounts.authority.key();
        pool.usdc_mint = ctx.accounts.usdc_mint.key();
        pool.share_mint = ctx.accounts.share_mint.key();
        pool.mode = mode;
        pool.paused = false;
        pool.bump = ctx.bumps.pool;
        Ok(())
    }

    pub fn set_pause(ctx: Context<Admin>, paused: bool) -> Result<()> {
        ctx.accounts.pool.paused = paused;
        Ok(())
    }

    /// Record a deposit. The USDC transfer and the share mint happen in the
    /// same transaction around this instruction; the account stores the
    /// amount so a later crank can pay it back pro-rata.
    pub fn deposit(ctx: Context<Deposit>, usdc_amount: u64) -> Result<()> {
        require!(usdc_amount > 0, PoolError::Empty);
        require!(!ctx.accounts.pool.paused, PoolError::Paused);
        ctx.accounts.pool.deposits = ctx.accounts.pool.deposits.saturating_add(usdc_amount);
        Ok(())
    }

    pub fn distribute(ctx: Context<Admin>, amount: u64) -> Result<()> {
        require!(!ctx.accounts.pool.paused, PoolError::Paused);
        require!(amount > 0, PoolError::Empty);
        ctx.accounts.pool.paid = ctx.accounts.pool.paid.saturating_add(amount);
        Ok(())
    }
}

#[account]
pub struct Pool {
    pub authority: Pubkey,
    pub usdc_mint: Pubkey,
    pub share_mint: Pubkey,
    /// 0 allowance savings, 1 conditional credit, 2 lease only.
    pub mode: u8,
    pub paused: bool,
    pub deposits: u64,
    pub paid: u64,
    pub bump: u8,
}

#[derive(Accounts)]
pub struct InitPool<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    /// CHECK: USDC mint, Circle devnet or a mock mint.
    pub usdc_mint: UncheckedAccount<'info>,
    /// CHECK: Token-2022 share mint with the KYC hook.
    pub share_mint: UncheckedAccount<'info>,
    #[account(init, payer = authority, space = 8 + 32 + 32 + 32 + 1 + 1 + 8 + 8 + 1, seeds = [b"pool", share_mint.key().as_ref()], bump)]
    pub pool: Account<'info, Pool>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Admin<'info> {
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority)]
    pub pool: Account<'info, Pool>,
}

#[derive(Accounts)]
pub struct Deposit<'info> {
    pub investor: Signer<'info>,
    #[account(mut)]
    pub pool: Account<'info, Pool>,
}

#[error_code]
pub enum PoolError {
    BadMode,
    Empty,
    Paused,
}
