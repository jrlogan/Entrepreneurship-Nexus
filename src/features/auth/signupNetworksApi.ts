import { callHttpFunction } from '../../services/httpFunctionClient';
import type { SignupNetwork } from '../../../functions/src/networks';

export type { SignupNetwork };

/** The networks someone can choose when creating an account. Works before sign-in. */
export const fetchSignupNetworks = async (): Promise<SignupNetwork[]> =>
  (await callHttpFunction<Record<string, never>, { networks: SignupNetwork[] }>('listSignupNetworks', {})).networks;
