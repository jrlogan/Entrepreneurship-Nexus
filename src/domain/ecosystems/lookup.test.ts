import { describe, expect, it } from 'vitest';
import { ecosystemName, findEcosystem } from './lookup';
import type { Ecosystem } from './types';

const network = (id: string, name: string): Ecosystem => ({
  id,
  name,
  region: '',
  settings: { interaction_privacy_default: 'network_shared' },
});

const loaded = [
  network('eco_new_haven', 'New Haven Innovation Cluster'),
  network('eco_connecticut', 'Connecticut Entrepreneur Network'),
];

describe('ecosystem lookup', () => {
  it('finds a network that exists only in the loaded list', () => {
    expect(findEcosystem(loaded, 'eco_connecticut')?.name).toBe('Connecticut Entrepreneur Network');
  });

  it('returns undefined for an unknown or missing id', () => {
    expect(findEcosystem(loaded, 'eco_elsewhere')).toBeUndefined();
    expect(findEcosystem(loaded, '')).toBeUndefined();
    expect(findEcosystem(loaded, null)).toBeUndefined();
  });

  it('names a loaded network', () => {
    expect(ecosystemName(loaded, 'eco_new_haven')).toBe('New Haven Innovation Cluster');
  });

  it('falls back to the caller wording, then to the id', () => {
    expect(ecosystemName(loaded, 'eco_elsewhere', 'this network')).toBe('this network');
    expect(ecosystemName(loaded, 'eco_elsewhere')).toBe('eco_elsewhere');
    expect(ecosystemName(loaded, undefined)).toBe('');
  });

  it('treats a blank stored name as missing', () => {
    expect(ecosystemName([network('eco_blank', '   ')], 'eco_blank', 'this network')).toBe('this network');
  });
});
