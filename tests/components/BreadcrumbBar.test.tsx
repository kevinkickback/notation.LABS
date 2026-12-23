import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { BreadcrumbBar } from '@/components/header/BreadcrumbBar';
import { useAppStore } from '@/lib/store';
import type { Game } from '@/lib/types';

const game: Game = { id: 'game', name: 'Visible game', notationProfile: 'standard', buttonLayout: ['A'], createdAt: 1, updatedAt: 1 };
beforeEach(() => { useAppStore.getState().resetSelection(); });
it('describes and navigates back from the displayed page while store selection is ahead', () => {
  useAppStore.setState({ selectedGameId: 'game', selectedCharacterId: 'pending-character' });
  render(<BreadcrumbBar selectedGame={game} />);
  expect(screen.getByText('Visible game').getAttribute('aria-current')).toBe('page');
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(useAppStore.getState().selectedGameId).toBeNull();
});
it('keeps the breadcrumb collapsed while leaving the library is pending', () => {
  useAppStore.getState().setSelectedGame('pending-game');
  render(<BreadcrumbBar />);
  expect(screen.queryByRole('navigation', { name: 'breadcrumb' })).toBeNull();
  expect(screen.getByText('Games').closest('[inert]')?.getAttribute('data-expanded')).toBe('false');
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
});

it('keeps outgoing crumbs mounted but hidden from assistive technology on the library', () => {
  const { rerender } = render(<BreadcrumbBar selectedGame={game} />);
  const gamesCrumb = screen.getByText('Games');
  rerender(<BreadcrumbBar />);
  expect(screen.getByText('Games')).toBe(gamesCrumb);
  expect(screen.queryByRole('navigation', { name: 'breadcrumb' })).toBeNull();
  const exitingGame = screen.getByText(game.name);
  expect(exitingGame.closest('[inert]')?.getAttribute('aria-hidden')).toBe('true');
  expect(exitingGame.hasAttribute('aria-current')).toBe(false);
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
});

it('shows a usable Back action in Settings when opened from the library', () => {
  const onBack = vi.fn();
  render(<BreadcrumbBar onBackFromSettings={onBack} />);
  expect(screen.getByText('Settings').getAttribute('aria-current')).toBe('page');
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(onBack).toHaveBeenCalledOnce();
});
