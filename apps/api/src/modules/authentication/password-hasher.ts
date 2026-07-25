import { hash, verify, type Options } from "@node-rs/argon2";

import type { ServerEnvironment } from "../../config/environment.js";

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
}

export const createArgon2idPasswordHasher = (
  environment: ServerEnvironment,
): PasswordHasher => {
  const options: Options = {
    algorithm: 2,
    memoryCost: environment.ARGON2_MEMORY_COST_KIB,
    parallelism: environment.ARGON2_PARALLELISM,
    timeCost: environment.ARGON2_TIME_COST,
  };

  return {
    hash: (password) => hash(password, options),
    verify: (passwordHash, password) => verify(passwordHash, password, options),
  };
};
