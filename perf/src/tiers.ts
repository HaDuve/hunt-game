// The PoC has one tier model and one auto-scaler: thread 4's, in poc/render/src/tiers.ts. The harness re-exports
// it so it measures exactly the tiers, budgets and scaling the renderer ships with.
export { TIERS, TIER, AutoScaler, BUDGET, plan, type TierName as Tier } from '../../poc/render/src/tiers';
