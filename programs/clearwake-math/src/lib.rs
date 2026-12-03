//! On-chain mirror of `lib/oracle.ts`.
//! Host `cargo test` runs this without devnet SOL. The Anchor sources in
//! `programs/mrv-oracle` call the same steps once a funded deployer exists.

pub const MAD_CONSISTENCY: f64 = 1.4826;
pub const OUTLIER_K: f64 = 3.0;
pub const MIN_PUBLISHERS: usize = 3;
pub const MAX_CI_HALF_WIDTH_RATIO: f64 = 0.15;
pub const MAD_ZERO_FLOOR_T: f64 = 1.0;
pub const MAD_ZERO_RELATIVE_FLOOR: f64 = 0.05;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Publisher {
    Onboard = 0,
    Ais = 1,
    Verifier = 2,
    ShipData = 3,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Status {
    Pending,
    Verified,
    Hold,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum HoldReason {
    NoSubmissions,
    TooFewPublishers,
    Outlier,
    TooFewInliers,
    WideInterval,
    NonPositiveReduction,
}

#[derive(Clone, Copy, Debug)]
pub struct Observation {
    pub publisher: Publisher,
    pub value: f64,
}

#[derive(Clone, Debug)]
pub struct Aggregate {
    pub median: f64,
    pub mad: f64,
    pub scaled_mad: f64,
    pub ci_low: f64,
    pub ci_high: f64,
    pub outliers: Vec<Publisher>,
    pub status: Status,
    pub reasons: Vec<HoldReason>,
    pub publisher_count: usize,
    pub used_publisher_count: usize,
}

pub fn median(values: &[f64]) -> f64 {
    let mut sorted = values.to_vec();
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let mid = sorted.len() / 2;
    if sorted.len() % 2 == 0 {
        (sorted[mid - 1] + sorted[mid]) / 2.0
    } else {
        sorted[mid]
    }
}

pub fn mad(values: &[f64], center: f64) -> f64 {
    let deviations: Vec<f64> = values.iter().map(|value| (value - center).abs()).collect();
    median(&deviations)
}

fn t_critical_95(df: usize) -> f64 {
    const TABLE: [f64; 21] = [
        0.0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201,
        2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086,
    ];
    if df < TABLE.len() {
        TABLE[df]
    } else if df >= 60 {
        2.0
    } else {
        2.086 - (df as f64 - 20.0) * 0.00215
    }
}

fn is_outlier(value: f64, med: f64, scaled_mad: f64) -> bool {
    let deviation = (value - med).abs();
    if deviation == 0.0 {
        return false;
    }
    if scaled_mad == 0.0 {
        let floor = MAD_ZERO_FLOOR_T.max(med.abs() * MAD_ZERO_RELATIVE_FLOOR);
        return deviation > floor;
    }
    deviation > OUTLIER_K * scaled_mad
}

/// Program state for one ship-period. Publishers submit once. Aggregation
/// does not pay while the status is pending or hold.
#[derive(Clone, Debug)]
pub struct ReportAccount {
    pub observations: Vec<Observation>,
    pub paused: bool,
}

impl ReportAccount {
    pub fn new() -> Self {
        Self { observations: Vec::new(), paused: true }
    }

    pub fn submit(&mut self, observation: Observation) -> Result<(), &'static str> {
        if self.observations.iter().any(|row| row.publisher == observation.publisher) {
            return Err("duplicate publisher");
        }
        if !observation.value.is_finite() {
            return Err("non-finite value");
        }
        self.observations.push(observation);
        let aggregate = aggregate(&self.observations);
        self.paused = aggregate.status != Status::Verified;
        Ok(())
    }
}

pub fn aggregate(observations: &[Observation]) -> Aggregate {
    if observations.is_empty() {
        return Aggregate {
            median: 0.0,
            mad: 0.0,
            scaled_mad: 0.0,
            ci_low: 0.0,
            ci_high: 0.0,
            outliers: Vec::new(),
            status: Status::Pending,
            reasons: vec![HoldReason::NoSubmissions],
            publisher_count: 0,
            used_publisher_count: 0,
        };
    }
    let values: Vec<f64> = observations.iter().map(|row| row.value).collect();
    if observations.len() < MIN_PUBLISHERS {
        let med = median(&values);
        return Aggregate {
            median: med,
            mad: mad(&values, med),
            scaled_mad: 0.0,
            ci_low: med,
            ci_high: med,
            outliers: Vec::new(),
            status: Status::Pending,
            reasons: vec![HoldReason::TooFewPublishers],
            publisher_count: observations.len(),
            used_publisher_count: observations.len(),
        };
    }
    let full_median = median(&values);
    let full_scaled = MAD_CONSISTENCY * mad(&values, full_median);
    let outliers: Vec<Publisher> = observations
        .iter()
        .filter(|row| is_outlier(row.value, full_median, full_scaled))
        .map(|row| row.publisher)
        .collect();
    let inlier_values: Vec<f64> = observations
        .iter()
        .filter(|row| !outliers.contains(&row.publisher))
        .map(|row| row.value)
        .collect();
    let published_median = if inlier_values.is_empty() { full_median } else { median(&inlier_values) };
    let published_mad = if inlier_values.is_empty() { 0.0 } else { mad(&inlier_values, published_median) };
    let published_scaled = MAD_CONSISTENCY * published_mad;
    let (ci_low, ci_high) = if inlier_values.len() < 2 || published_scaled == 0.0 {
        (published_median, published_median)
    } else {
        let half = t_critical_95(inlier_values.len() - 1) * (published_scaled / (inlier_values.len() as f64).sqrt());
        (published_median - half, published_median + half)
    };
    let mut reasons = Vec::new();
    if !outliers.is_empty() {
        reasons.push(HoldReason::Outlier);
    }
    if inlier_values.len() < MIN_PUBLISHERS {
        reasons.push(HoldReason::TooFewInliers);
    }
    if published_median <= 0.0 {
        reasons.push(HoldReason::NonPositiveReduction);
    }
    let half = (ci_high - ci_low) / 2.0;
    let ratio = if published_median > 0.0 { half / published_median } else if half > 0.0 { f64::INFINITY } else { 0.0 };
    if ratio > MAX_CI_HALF_WIDTH_RATIO {
        reasons.push(HoldReason::WideInterval);
    }
    Aggregate {
        median: published_median,
        mad: published_mad,
        scaled_mad: published_scaled,
        ci_low,
        ci_high,
        outliers,
        status: if reasons.is_empty() { Status::Verified } else { Status::Hold },
        reasons,
        publisher_count: observations.len(),
        used_publisher_count: inlier_values.len(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn obs(values: &[f64]) -> Vec<Observation> {
        let publishers = [Publisher::Onboard, Publisher::Ais, Publisher::Verifier, Publisher::ShipData];
        values.iter().enumerate().map(|(index, value)| Observation { publisher: publishers[index], value: *value }).collect()
    }

    #[test]
    fn verifies_a_tight_cluster_and_holds_one_outlier() {
        let tight = aggregate(&obs(&[239.1, 244.4, 237.1, 242.9]));
        assert_eq!(tight.status, Status::Verified);
        assert!(tight.outliers.is_empty());
        let spiked = aggregate(&obs(&[500.0, 220.0, 224.0, 218.0]));
        assert_eq!(spiked.status, Status::Hold);
        assert_eq!(spiked.outliers, vec![Publisher::Onboard]);
        assert!((spiked.median - 220.0).abs() < 1.0);
    }

    #[test]
    fn stays_pending_below_quorum_and_pauses_the_account() {
        let mut report = ReportAccount::new();
        report.submit(Observation { publisher: Publisher::Onboard, value: 100.0 }).unwrap();
        report.submit(Observation { publisher: Publisher::Ais, value: 400.0 }).unwrap();
        assert!(report.paused);
        assert_eq!(aggregate(&report.observations).status, Status::Pending);
    }

    #[test]
    fn opens_payout_only_after_a_verified_quorum() {
        let mut report = ReportAccount::new();
        for (publisher, value) in [
            (Publisher::Onboard, 239.1),
            (Publisher::Ais, 244.4),
            (Publisher::Verifier, 237.1),
            (Publisher::ShipData, 242.9),
        ] {
            report.submit(Observation { publisher, value }).unwrap();
        }
        assert!(!report.paused);
    }

    #[test]
    fn pauses_again_when_a_later_submission_is_an_outlier() {
        let mut report = ReportAccount::new();
        report.submit(Observation { publisher: Publisher::Ais, value: 220.0 }).unwrap();
        report.submit(Observation { publisher: Publisher::Verifier, value: 224.0 }).unwrap();
        report.submit(Observation { publisher: Publisher::ShipData, value: 218.0 }).unwrap();
        assert!(!report.paused);
        report.submit(Observation { publisher: Publisher::Onboard, value: 500.0 }).unwrap();
        assert!(report.paused);
        assert_eq!(aggregate(&report.observations).status, Status::Hold);
    }

    #[test]
    fn holds_a_wide_cluster_without_a_single_outlier() {
        let result = aggregate(&obs(&[100.0, 140.0, 180.0, 220.0]));
        assert!(result.outliers.is_empty());
        assert!(result.reasons.contains(&HoldReason::WideInterval));
        assert_eq!(result.status, Status::Hold);
    }
}
