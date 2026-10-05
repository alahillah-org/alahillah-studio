// Hero is at _v 1: no upgrades yet. Add upgrades[N] (N → N+1, pure, tested) on a structural change.
import type { Props } from "../core/define.ts";

export const heroUpgrades: Readonly<Record<number, (props: Props) => Props>> = {};
