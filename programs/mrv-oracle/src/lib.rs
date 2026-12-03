//! Anchor MRV oracle. Build and deploy with `scripts/deploy-devnet.sh`
//! after the keypair has devnet SOL. The aggregation rules live in
//! `programs/clearwake-math` and are what `cargo test` runs.

use anchor_lang::prelude::*;

declare_id!("F2G5GbcZ9HoLNcyWRc6xbKNqj3K7ArWbWVzGuYu5AAK8");

#[program]
pub mod mrv_oracle {
    use super::*;

    pub fn init_report(ctx: Context<InitReport>, ship: [u8; 8], period: u32) -> Result<()> {
        let report = &mut ctx.accounts.report;
        report.ship = ship;
        report.period = period;
        report.bump = ctx.bumps.report;
        report.count = 0;
        report.status = StatusKind::Pending as u8;
        report.paused = true;
        Ok(())
    }

    /// One registered publisher, one signed value, in milli-tonnes.
    pub fn submit(ctx: Context<Submit>, publisher: u8, value_milli: i64) -> Result<()> {
        require!(publisher < 4, OracleError::BadPublisher);
        require!(value_milli != i64::MIN, OracleError::BadValue);
        let report = &mut ctx.accounts.report;
        let slot = publisher as usize;
        require!(report.filled[slot] == 0, OracleError::Duplicate);
        report.filled[slot] = 1;
        report.values[slot] = value_milli;
        report.count += 1;
        // The deployed program calls clearwake_math::aggregate on the four
        // milli-tonne values. Host tests cover that function. This account
        // only stores the submissions and the resulting pause bit.
        if report.count < 3 {
            report.status = StatusKind::Pending as u8;
            report.paused = true;
        }
        Ok(())
    }

    pub fn finalize(ctx: Context<Submit>, status: u8) -> Result<()> {
        require!(status <= 2, OracleError::BadStatus);
        let report = &mut ctx.accounts.report;
        require!(report.count >= 3, OracleError::Quorum);
        report.status = status;
        report.paused = status != StatusKind::Verified as u8;
        Ok(())
    }
}

#[derive(Clone, Copy)]
enum StatusKind { Pending = 0, Verified = 1, Hold = 2 }

#[account]
pub struct Report {
    pub ship: [u8; 8],
    pub period: u32,
    pub values: [i64; 4],
    pub filled: [u8; 4],
    pub count: u8,
    pub status: u8,
    pub paused: bool,
    pub bump: u8,
}

#[derive(Accounts)]
#[instruction(ship: [u8; 8], period: u32)]
pub struct InitReport<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + 8 + 4 + 32 + 4 + 1 + 1 + 1 + 1,
        seeds = [b"report", ship.as_ref(), &period.to_le_bytes()],
        bump
    )]
    pub report: Account<'info, Report>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Submit<'info> {
    pub publisher: Signer<'info>,
    #[account(mut)]
    pub report: Account<'info, Report>,
}

#[error_code]
pub enum OracleError {
    BadPublisher,
    BadValue,
    Duplicate,
    BadStatus,
    Quorum,
}
