"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const networks_1 = require("./networks");
(0, node_test_1.default)('lists networks by their current name, with nothing but public fields', () => {
    const list = (0, networks_1.signupNetworks)([
        { id: 'eco_b', data: { name: ' Statewide ', region: 'Connecticut', settings: { feature_flags: {} }, portal_links: [] } },
        { id: 'eco_a', data: { name: 'City', region: undefined } },
    ]);
    strict_1.default.deepEqual(list, [
        { id: 'eco_a', name: 'City', region: '' },
        { id: 'eco_b', name: 'Statewide', region: 'Connecticut' },
    ]);
});
(0, node_test_1.default)('leaves out hidden networks and records without a name', () => {
    strict_1.default.deepEqual((0, networks_1.signupNetworks)([
        { id: 'eco_hidden', data: { name: 'Hidden', hidden_from_signup: true } },
        { id: 'eco_blank', data: { name: '  ' } },
        { id: 'eco_missing', data: undefined },
    ]), []);
});
