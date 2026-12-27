// Preload with node --import to exercise the CLI with deterministic SDK responses.
import { cutoff, mockAll } from "./fixtures.mjs";

Date.now = () => cutoff + 120_000;
mockAll();
