"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.signupNetworks = void 0;
const text = (value) => (typeof value === 'string' ? value.trim() : '');
/**
 * `hidden_from_signup` leaves a network out of the list without closing it:
 * invitations to it still work.
 */
const signupNetworks = (records) => records
    .filter(({ data }) => data?.hidden_from_signup !== true && text(data?.name) !== '')
    .map(({ id, data }) => ({ id, name: text(data?.name), region: text(data?.region) }))
    .sort((a, b) => a.name.localeCompare(b.name));
exports.signupNetworks = signupNetworks;
