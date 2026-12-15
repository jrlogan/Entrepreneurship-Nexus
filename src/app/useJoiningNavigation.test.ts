import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useJoiningNavigation } from './useJoiningNavigation';
import type { ViewMode } from './types';

function setup(start: ViewMode) {
  const redirect = vi.fn();
  const refresh = vi.fn();
  const hook = renderHook(({view, unsigned}: {view:ViewMode; unsigned:boolean}) =>
    useJoiningNavigation(view, unsigned, redirect, refresh),
    {initialProps: {view:start, unsigned:false}});
  return { ...hook, redirect, refresh };
}

it('keeps the completion button mounted and respects the first guide click despite a late unsigned result', () => {
  const {result,rerender,redirect,refresh} = setup('join_network');
  result.current();
  rerender({view:'join_network',unsigned:false});
  rerender({view:'integration',unsigned:true});
  rerender({view:'integration',unsigned:false});
  expect(redirect).not.toHaveBeenCalled();
  expect(refresh).not.toHaveBeenCalled();
  rerender({view:'directory',unsigned:false});
  rerender({view:'reports',unsigned:false});
  expect(refresh).toHaveBeenCalledTimes(1);
});

it('respects a guide link while still prompting unsigned admins on normal entry', () => {
  const guide = setup('integration');
  guide.rerender({view:'integration',unsigned:true});
  expect(guide.redirect).not.toHaveBeenCalled();
  const entry = setup('dashboard');
  entry.rerender({view:'dashboard',unsigned:true});
  entry.rerender({view:'integration',unsigned:true});
  expect(entry.redirect).toHaveBeenCalledTimes(1);
});
