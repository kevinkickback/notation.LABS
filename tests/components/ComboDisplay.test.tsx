import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ComboDisplay } from '@/components/combo/ComboDisplay';
import { getRepeatParenIndices } from '@/components/combo/comboDisplayUtils';
import { ButtonIcon } from '@/components/combo/icons/ButtonIcon';
import { MotionIcon } from '@/components/combo/icons/MotionIcon';
import { parseComboNotation } from '@/lib/parser';
import type { ComboToken, Game } from '@/lib/types';

const mockSettings = vi.hoisted(() => ({
    iconSeparatorStyle: undefined as 'inline' | 'connected' | undefined,
    accentColor: '#35d07f',
}));

vi.mock('@/context/SettingsContext', () => ({
    useSettings: () => ({
        ...mockSettings,
        colorTheme: 'dark',
        fontFamily: 'system-ui',
        notationColors: { direction: '#fff', separator: '#ccc' },
        displayMode: 'colored-text',
        iconStyle: 'round',
        motionIconStyle: 'joystick',
        characterCardOrientation: 'landscape',
        comboScale: 1,
        autoUpdate: true,
        confirmBeforeDelete: false,
        videoPlayerSize: 'lg',
        gameCardSize: 180,
        characterCardSize: 180,
    }),
}));

describe('ComboDisplay', () => {
    it('distinguishes inline icons while preserving the written separators in colored text', () => {
        const notation = '2A , 2B > 5C |> j.4C';
        const tokens = parseComboNotation(notation, ['A', 'B', 'C']);
        const { container, rerender } = render(<ComboDisplay tokens={tokens} mode="visual-icons" />);
        for (const name of ['Link', 'Chain', 'Landing']) {
            expect(screen.getByRole('img', { name }).tagName.toLowerCase()).toBe('svg');
        }
        expect(container.querySelector('.combo-connected')).toBeNull();
        rerender(<ComboDisplay tokens={tokens} mode="colored-text" />);
        expect(container.textContent).toBe(notation.replace(/ /g, ''));
    });

    it.each(['inline', 'connected'] as const)('renders Standard boundary aliases as chains in %s mode', (iconSeparatorStyle) => {
        const tokens = parseComboNotation('L > M → H » L');
        render(<ComboDisplay tokens={tokens} mode="visual-icons" iconSeparatorStyle={iconSeparatorStyle} />);
        expect(screen.getAllByRole('img', { name: 'Chain' })).toHaveLength(3);
        expect(screen.queryByRole('img', { name: 'Move boundary' })).toBeNull();
    });

    it.each(['inline', 'connected'] as const)('renders word-form link aliases as links in %s mode', (iconSeparatorStyle) => {
        const tokens = parseComboNotation('L link M LINKED H');
        render(<ComboDisplay tokens={tokens} mode="visual-icons" iconSeparatorStyle={iconSeparatorStyle} />);
        expect(screen.getAllByRole('img', { name: 'Link' })).toHaveLength(2);
    });

    it.each(['j.H > (Land) > 2M', 'j.H > |> 2M', 'j.H |> > 2M'])(
        'attaches the landing marker across adjacent boundaries in %s',
        (notation) => {
            const tokens = parseComboNotation(notation);
            const { container } = render(<ComboDisplay tokens={tokens} mode="visual-icons" iconSeparatorStyle="connected" />);
            const tiles = container.querySelectorAll('.combo-connected-tile');
            expect(tiles).toHaveLength(2);
            expect(tiles[0].contains(screen.getByRole('img', { name: 'Landing' }))).toBe(true);
            expect(tiles[1].getAttribute('data-leading')).toBe('landing');
            expect(screen.queryByRole('img', { name: 'Chain' })).toBeNull();
        },
    );

    it('coalesces landing shorthand in Inline icons and preserves the source in colored text', () => {
        const tokens = parseComboNotation('j.H > (Land) > 2M');
        const { container, rerender } = render(<ComboDisplay tokens={tokens} mode="visual-icons" />);
        expect(screen.getByRole('img', { name: 'Landing' })).toBeTruthy();
        expect(screen.queryByRole('img', { name: 'Chain' })).toBeNull();

        rerender(<ComboDisplay tokens={tokens} mode="colored-text" />);
        expect(container.textContent).toBe('j.H>(Land)>2M');
    });

    it('uses the separator color override for connected marks', () => {
        const tokens = parseComboNotation('L , M > H |> L');
        const { container } = render(
            <ComboDisplay
                tokens={tokens}
                mode="visual-icons"
                iconSeparatorStyle="connected"
                notationColors={{ direction: '#fff', separator: '#c84070' }}
            />,
        );
        const layout = container.querySelector<HTMLElement>('.combo-connected');
        expect(layout?.style.getPropertyValue('--combo-separator-color')).toContain('oklch(from #c84070 ');
    });

    it.each([
        ['#e8e8e8', '#000'],
        ['#111111', '#fff'],
    ])('adds a contrasting inner ring to the Tekken button with accent %s', (accentColor, foreground) => {
        render(<ButtonIcon button="1" notationProfile="tekken" accentColor={accentColor} />);
        const source = screen.getByRole('img', { name: 'Button 1' }).querySelector('image')?.getAttribute('href') ?? '';
        const svg = decodeURIComponent(source);
        expect(svg).toContain(`stop-color:${accentColor}`);
        expect(svg).toContain(`<circle r="10" fill="none" stroke="${foreground}" stroke-width="3"/>`);
    });

    it('attaches the landing indicator to the outgoing tile and marks the finish', () => {
        mockSettings.iconSeparatorStyle = 'connected';
        try {
            const tokens = parseComboNotation('2A(3) , 2B > 5C (land) j.4C', ['A', 'B', 'C']);
            const { container } = render(<ComboDisplay tokens={tokens} mode="visual-icons" />);
            expect(screen.getByRole('img', { name: 'Link' }).getAttribute('data-connector')).toBe('link');
            expect(screen.getByRole('img', { name: 'Chain' }).getAttribute('data-connector')).toBe('chain');
            expect(screen.getByRole('img', { name: 'Landing' }).getAttribute('data-connector')).toBe('landing');
            const tiles = container.querySelectorAll('.combo-connected-tile');
            expect(tiles).toHaveLength(4);
            expect(tiles[0].textContent).toContain('(3)');
            expect(tiles[2].getAttribute('data-trailing')).toBe('landing');
            expect(tiles[2].contains(screen.getByRole('img', { name: 'Landing' }))).toBe(true);
            expect(tiles[3].getAttribute('data-leading')).toBe('landing');
            expect(tiles[3].getAttribute('data-trailing')).toBe('finish');
        } finally {
            mockSettings.iconSeparatorStyle = undefined;
        }
    });

    for (const mode of ['colored-text', 'visual-icons'] as const) {
        it.each([
            { notation: '((2L > 5M)x2 > 5H)x3', opens: 2, repeat2: ')×2', repeat3: ')×3' },
            { notation: '((L)x2)x3', opens: 1, repeat2: '×2', repeat3: ')×3' },
            { notation: '(L > M)x2 > (H)x3', opens: 1, repeat2: ')×2', repeat3: '×3' },
        ])(`pairs repeat boundaries in ${mode} for $notation`, ({ notation, opens, repeat2, repeat3 }) => {
            const tokens = parseComboNotation(notation, ['L', 'M', 'H']);
            const { container } = render(<ComboDisplay tokens={tokens} mode={mode} />);
            expect(screen.getAllByText('(', { exact: true })).toHaveLength(opens);
            expect(screen.getAllByText(')', { exact: true })).toHaveLength(opens);
            const labels = [...container.querySelectorAll('sup')];
            expect(labels.map(label => label.textContent)).toEqual(['×2', '×3']);
            expect(labels[0].parentElement?.textContent).toBe(repeat2);
            expect(labels[1].parentElement?.textContent).toBe(repeat3);
        });

        it(`keeps symbolic nested repeat labels in ${mode}`, () => {
            const tokens = parseComboNotation('((L > M)xN > H)x3', ['L', 'M', 'H']);
            const { container } = render(<ComboDisplay tokens={tokens} mode={mode} />);
            expect(screen.getAllByText('(', { exact: true })).toHaveLength(2);
            expect(screen.getAllByText(')', { exact: true })).toHaveLength(2);
            expect([...container.querySelectorAll('sup')].map(label => label.parentElement?.textContent)).toEqual([')×N', ')×3']);
        });

        it(`keeps collapsed single-button repeats without parentheses in ${mode}`, () => {
            const tokens = parseComboNotation('LLL', ['L']);
            render(<ComboDisplay tokens={tokens} mode={mode} />);
            expect(screen.queryByText('(', { exact: true })).toBeNull();
            expect(screen.queryByText(')', { exact: true })).toBeNull();
            expect(screen.getByText('×3')).toBeTruthy();
        });
    }

    it.each(['or', 'OR', '/', '_', 'xx', 'XX'])('keeps tilde, plus and %s inside one connected input tile', (alternative) => {
        const tokens = parseComboNotation(`6K~5P+5H ${alternative} 5P > 2K`, ['K', 'P', 'H']);
        const { container } = render(<ComboDisplay tokens={tokens} mode="visual-icons" iconSeparatorStyle="connected" />);
        const tiles = container.querySelectorAll('.combo-connected-tile');
        expect(tiles).toHaveLength(2);
        expect(tiles[0].textContent).toMatch(/K.*~.*P.*\+.*H.*(?:or|\/|_|xx).*P/i);
        expect(screen.getByRole('img', { name: 'Chain' })).toBeTruthy();
    });

    it('ignores unmatched repeat markers while pairing complete nested groups', () => {
        const tokens = parseComboNotation('(L > M)x2', ['L', 'M']);
        const incomplete: ComboToken[] = [
            { type: 'repeat-end', value: ')', rawValue: ')', repeatCount: 3 },
            { type: 'repeat-start', value: '(', rawValue: '(' },
            ...tokens,
        ];
        const indices = getRepeatParenIndices(incomplete);
        expect([...indices].sort((a, b) => a - b)).toEqual([2, incomplete.length - 1]);
    });

    it.each([
        ['360', 1],
        ['720', 2],
        ['1080', 3],
    ] as const)('renders %s with repeated SPD assets', (motion, repeatCount) => {
        render(<MotionIcon motion={motion} />);

        const icon = screen.getByRole('img', { name: motion });
        expect(icon.querySelectorAll('img')).toHaveLength(repeatCount);
        for (const image of icon.querySelectorAll('img')) {
            expect(image.getAttribute('src')).toMatch(
                /^(?:data:image\/svg\+xml|.*spd\.svg)/,
            );
            expect(image.style.height).toBe('48px');
            expect(image.style.width).toBe('auto');
            expect(image.style.maxWidth).toBe('none');
        }
    });

    it('renders 360 as one complete revolution in arrow mode', () => {
        render(<MotionIcon motion="360" iconStyle="arrows" />);

        expect(screen.getAllByRole('img')).toHaveLength(8);
    });

    it('uses external SVG assets for both joystick and arrow motion styles', () => {
        const { container, rerender } = render(
            <MotionIcon motion="236" iconStyle="joystick" />,
        );

        expect(container.querySelectorAll('img')).toHaveLength(1);
        expect(container.querySelector('svg')).toBeNull();

        rerender(<MotionIcon motion="236" iconStyle="arrows" />);

        expect(container.querySelectorAll('img')).toHaveLength(3);
        expect(container.querySelector('svg')).toBeNull();
    });

    it('inherits bracketed button color for preceding direction tokens', () => {
        const tokens: ComboToken[] = [
            { type: 'direction', value: '5', rawValue: '5' },
            { type: 'modifier', value: '[D]', rawValue: '[D]' },
            { type: 'separator', value: '>', rawValue: '>' },
        ];

        const game: Game = {
            id: 'game-1',
            name: 'Under Night In-Birth II Sys-Celes',
            buttonLayout: ['A', 'B', 'C', 'D'],
            notationProfile: 'standard',
            buttonColors: {
                D: '#123456',
            },
            createdAt: Date.now(),
            updatedAt: Date.now(),
        };

        render(<ComboDisplay tokens={tokens} game={game} mode="colored-text" />);

        const directionFive = screen.getByText('5');
        const heldButton = screen.getByText('[D]');

        expect(directionFive.getAttribute('style')).toContain('oklch(from #123456 ');
        expect(heldButton.getAttribute('style')).toContain('oklch(from #123456 ');
    });

    it('applies correct per-hit button colors for repeat notation (5L > 6H)x3', () => {
        const game: Game = {
            id: 'game-2',
            name: 'Custom Fighter',
            buttonLayout: ['L', 'M', 'H'],
            notationProfile: 'standard',
            buttonColors: {
                L: '#123456',
                H: '#abcdef',
            },
            createdAt: Date.now(),
            updatedAt: Date.now(),
        };

        const tokens = parseComboNotation('(5L > 6H)x3', game.buttonLayout);

        render(<ComboDisplay tokens={tokens} game={game} mode="colored-text" />);

        const directionFive = screen.getByText('5');
        const directionSix = screen.getByText('6');
        const buttonL = screen.getByText('L');
        const buttonH = screen.getByText('H');

        expect(directionFive.getAttribute('style')).toContain('oklch(from #123456 ');
        expect(buttonL.getAttribute('style')).toContain('oklch(from #123456 ');
        expect(directionSix.getAttribute('style')).toContain('oklch(from #abcdef ');
        expect(buttonH.getAttribute('style')).toContain('oklch(from #abcdef ');
    });

    it.each(['colored-text', 'visual-icons'] as const)(
        'uses one neutral separator color for grouping parentheses in %s mode',
        (mode) => {
            const game: Game = {
                id: `grouping-parentheses-${mode}`,
                name: 'Custom Fighter',
                notationProfile: 'standard',
                buttonLayout: ['L', 'M', 'H'],
                buttonColors: {
                    L: '#123456',
                    M: '#abcdef',
                    H: '#fedcba',
                },
                createdAt: 1,
                updatedAt: 1,
            };
            const tokens = parseComboNotation(
                '(214L or 236M+H)',
                game.buttonLayout,
            );

            render(<ComboDisplay tokens={tokens} game={game} mode={mode} />);

            const openingParen = screen.getByText('(');
            const closingParen = screen.getByText(')');

            for (const paren of [openingParen, closingParen]) {
                expect(paren.getAttribute('style')).toContain(
                    'oklch(from #ccc ',
                );
                expect(paren.getAttribute('class')).not.toContain('opacity-60');
            }
        },
    );

    it('renders bracket button modifier as icon flanked by bracket spans in icon mode', () => {
        const tokens: ComboToken[] = [
            { type: 'modifier', value: '[D]', rawValue: '[D]' },
        ];

        const game: Game = {
            id: 'game-1',
            name: 'Test Fighter',
            buttonLayout: ['A', 'B', 'C', 'D'],
            notationProfile: 'standard',
            buttonColors: { D: '#123456' },
            createdAt: Date.now(),
            updatedAt: Date.now(),
        };

        render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" />);

        // Bracket characters must be rendered around the button icon.
        expect(screen.getAllByText('[').length).toBeGreaterThan(0);
        expect(screen.getAllByText(']').length).toBeGreaterThan(0);
        // Raw "[D]" text must not appear — the bracket + icon structure replaces it.
        expect(screen.queryByText('[D]')).toBeNull();
        expect(screen.getByRole('img', { name: 'Hold Button D' })).not.toBeNull();
    });

    it('renders released buttons with inverse delimiters in icon mode', () => {
        const game: Game = {
            id: 'game-release',
            name: 'Test Fighter',
            notationProfile: 'standard',
            buttonLayout: ['L'],
            buttonColors: { L: '#123456' },
            createdAt: Date.now(),
            updatedAt: Date.now(),
        };
        const tokens = parseComboNotation('22]L[', game.buttonLayout);

        render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" />);

        expect(screen.getByRole('img', { name: 'Release Button L' })).not.toBeNull();
        expect(screen.getByText(']')).not.toBeNull();
        expect(screen.getByText('[')).not.toBeNull();
        expect(screen.queryByText(']L[')).toBeNull();
    });

    it('renders bracketed numpad inputs as held directions unless configured as buttons', () => {
        const directionGame: Game = {
            id: 'numpad-hold',
            name: 'Numpad Fighter',
            notationProfile: 'standard',
            buttonLayout: ['L', 'M', 'H'],
            createdAt: Date.now(),
            updatedAt: Date.now(),
        };
        const buttonGame: Game = {
            ...directionGame,
            id: 'numeric-buttons',
            buttonLayout: ['1', '2', '3', '4'],
        };
        const tokens = parseComboNotation('[2]', directionGame.buttonLayout);

        const { rerender } = render(
            <ComboDisplay tokens={tokens} game={directionGame} mode="visual-icons" />,
        );

        const heldDown = screen.getByRole('img', { name: 'Hold Down' });
        expect(heldDown.getAttribute('class')).toContain('motion-icon--hold');
        expect(screen.queryByRole('img', { name: 'Hold Button 2' })).toBeNull();

        rerender(
            <ComboDisplay tokens={tokens} game={buttonGame} mode="visual-icons" />,
        );

        expect(screen.getByRole('img', { name: 'Hold Button 2' })).not.toBeNull();
        expect(screen.queryByRole('img', { name: 'Hold Down' })).toBeNull();
    });

    it('keeps [charge] as text in icon mode (special keyword, not a button)', () => {
        const tokens: ComboToken[] = [
            { type: 'modifier', value: '[charge]', rawValue: '[charge]' },
        ];

        render(<ComboDisplay tokens={[...tokens]} mode="visual-icons" />);

        expect(screen.getByText('[charge]')).not.toBeNull();
    });

    it('renders NRS directions sequentially with accessible button names', () => {
        const game: Game = {
            id: 'mk1',
            name: 'Mortal Kombat 1',
            notationProfile: 'nrs',
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation('DF1 AMP', game.buttonLayout, {
            profile: 'nrs',
        });

        render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" />);

        expect(screen.getByRole('img', { name: 'Down' })).not.toBeNull();
        expect(screen.getByRole('img', { name: 'Forward' })).not.toBeNull();
        expect(
            screen.getByRole('img', { name: 'Button 1, Attack 1' }),
        ).not.toBeNull();
        expect(
            screen.getByRole('img', { name: 'AMP, Amplified move' }),
        ).not.toBeNull();
    });

    it('renders common Injustice inputs through the NRS profile', () => {
        const game: Game = {
            id: 'injustice-2',
            name: 'Injustice 2',
            notationProfile: 'nrs',
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation('B3 > JI2 xx BF2 MB', game.buttonLayout, {
            profile: 'nrs',
        });

        render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" />);

        expect(
            screen.getByRole('img', { name: 'Button 3, Attack 3' }),
        ).not.toBeNull();
        expect(
            screen.getByRole('img', { name: 'JI, Jump-in attack' }),
        ).not.toBeNull();
        expect(screen.getByRole('img', { name: 'MB, Meter Burn' })).not.toBeNull();
    });

    it('renders MK1 legend buttons, diagonals, and annotations accessibly', () => {
        const game: Game = {
            id: 'mk1-legend',
            name: 'Mortal Kombat 1',
            notationProfile: 'nrs',
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation(
            'U/F 1, TH BL FL K, JF 2 EX (HOLD), (SWAP SIDE), (AIR) 3',
            game.buttonLayout,
            { profile: 'nrs' },
        );

        render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" />);

        expect(screen.getByRole('img', { name: 'Up Forward' })).not.toBeNull();
        expect(screen.getByRole('img', { name: 'Button TH, Throw' })).not.toBeNull();
        expect(screen.getByRole('img', { name: 'Button BL, Block' })).not.toBeNull();
        expect(
            screen.getByRole('img', { name: 'Button FL, Flip Stance' }),
        ).not.toBeNull();
        expect(
            screen.getByRole('img', { name: 'Button K, Kameo Input' }),
        ).not.toBeNull();
        expect(screen.getByRole('img', { name: 'JF, Jump forward' })).not.toBeNull();
        expect(
            screen.getByRole('img', { name: 'Hold Button 2, Attack 2' }),
        ).not.toBeNull();
        expect(
            screen.queryByRole('img', { name: '(hold), Hold the preceding input' }),
        ).toBeNull();
        expect(
            screen.getByRole('img', {
                name: '(swap side), Switch sides during the combo',
            }),
        ).not.toBeNull();
        expect(screen.getByRole('img', { name: 'AIR, Airborne input' })).not.toBeNull();
    });

    it('renders recognized Standard mechanics as labeled badges', () => {
        const game: Game = {
            id: 'standard-game',
            name: 'Standard Fighter',
            notationProfile: 'standard',
            buttonLayout: ['L', 'M', 'H'],
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation('iad jc. (whiff)', game.buttonLayout, {
            profile: 'standard',
        });

        render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" />);

        expect(screen.getByRole('img', { name: 'iad mechanic' })).not.toBeNull();
        expect(screen.getByRole('img', { name: 'jc. mechanic' })).not.toBeNull();
        expect(
            screen.getByRole('img', { name: '(whiff) mechanic' }),
        ).not.toBeNull();
    });

    it('renders recognized Tekken mechanics and states as labeled badges', () => {
        const game: Game = {
            id: 'tekken-8-mechanics',
            name: 'Tekken 8',
            notationProfile: 'tekken',
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation(
            'f+2 W! WB! WS H. FD/FT',
            game.buttonLayout,
            { profile: 'tekken' },
        );

        render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" />);

        for (const mechanic of ['WS', 'H.', 'FD/FT']) {
            expect(
                screen.getByRole('img', { name: `${mechanic} mechanic` }),
            ).not.toBeNull();
        }
        expect(screen.getByRole('img', { name: 'W!, Wall splat' })).not.toBeNull();
        expect(screen.getByRole('img', { name: 'WB!, Wall break' })).not.toBeNull();
    });

    it('renders expanded Tekken legend terms with accessible meanings', () => {
        const game: Game = {
            id: 'tekken-legend',
            name: 'Tekken',
            notationProfile: 'tekken',
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation(
            '(1),2*(max) ► (Switch) ► iWS,3,S! ► Heat Smash',
            game.buttonLayout,
            { profile: 'tekken' },
        );

        render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" />);

        expect(
            screen.getByLabelText('Start required omitted input'),
        ).not.toBeNull();
        expect(screen.getByLabelText('End required omitted input')).not.toBeNull();
        expect(
            screen.getByRole('img', {
                name: '*(max), Hold the preceding button to maximum level',
            }),
        ).not.toBeNull();
        expect(
            screen.getByRole('img', { name: '(Switch), Side switch' }),
        ).not.toBeNull();
        expect(
            screen.getByRole('img', {
                name: 'iWS, Instant While Standing',
            }),
        ).not.toBeNull();
        expect(
            screen.getByRole('img', { name: 'S!, Screw attack' }),
        ).not.toBeNull();
        expect(
            screen.getByRole('img', { name: 'Heat Smash, Heat Smash' }),
        ).not.toBeNull();
    });

    it('renders Tekken neutral and distinguishes tap from held directions', () => {
        const game: Game = {
            id: 'tekken-8',
            name: 'Tekken 8',
            notationProfile: 'tekken',
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation('f,N,D/F+2', game.buttonLayout, {
            profile: 'tekken',
        });

        render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" />);

        expect(screen.getByRole('img', { name: 'Tap Forward' })).not.toBeNull();
        expect(screen.getByRole('img', { name: 'Neutral' })).not.toBeNull();
        expect(
            screen.getByRole('img', { name: 'Hold Down Forward' }),
        ).not.toBeNull();
        expect(
            screen
                .getByRole('img', { name: 'Hold Down Forward' })
                .getAttribute('class'),
        ).toContain('motion-icon--hold');
        expect(
            screen.getByRole('img', { name: 'Button 2, Right Punch' }),
        ).not.toBeNull();
        expect(screen.queryByText('H')).toBeNull();
    });

    it.each(['inline', 'connected'] as const)('renders the four Tekken attack assets in %s icon mode', (iconSeparatorStyle) => {
        const game: Game = {
            id: 'tekken-artwork',
            name: 'Tekken',
            notationProfile: 'tekken',
            buttonLayout: ['1', '2', '3', '4', 'X'],
            buttonColors: { '1': '#b01020', '2': '#010abc', X: '#ab1234' },
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation('1+2 > 3+4 > X', game.buttonLayout, { profile: 'tekken' });
        const { rerender } = render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" iconSeparatorStyle={iconSeparatorStyle} />);
        const labels = ['Button 1, Left Punch', 'Button 2, Right Punch', 'Button 3, Left Kick', 'Button 4, Right Kick'];
        const assets = labels.map(name => screen.getByRole('img', { name }).querySelector('image')?.getAttribute('href'));
        expect(assets.every(source => source && /(?:data:image\/svg\+xml|\.svg)/.test(source))).toBe(true);
        expect(new Set(assets).size).toBe(4);
        for (const label of labels) {
            const button = screen.getByRole('img', { name: label });
            expect(button.getAttribute('width')).toBe('36');
            expect(button.getAttribute('height')).toBe('36');
            expect(button.querySelector('circle, rect, path')).toBeNull();
            const svg = decodeURIComponent(button.querySelector('image')?.getAttribute('href') ?? '');
            expect(svg).toContain('stop-color:#35d07f');
            expect(svg).toContain('fill:#e8e8e8');
        }
        expect(screen.getByRole('img', { name: 'Button X' }).getAttribute('style')).toContain('#35d07f');
        expect(screen.getByRole('img', { name: 'Button X' }).getAttribute('width')).toBe('30');

        rerender(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" iconSeparatorStyle={iconSeparatorStyle} scale={1.5} />);
        expect(screen.getByRole('img', { name: labels[0] }).getAttribute('width')).toBe('54');

        rerender(<ComboDisplay tokens={tokens} game={game} mode="colored-text" />);
        for (const label of ['1', '2', '3', '4', 'X']) {
            expect(screen.getByText(label, { exact: true }).getAttribute('style')).toContain('#35d07f');
        }
    });

    it('applies NRS hold annotations to preceding directions and buttons', () => {
        const game: Game = {
            id: 'mk1-holds',
            name: 'Mortal Kombat 1',
            notationProfile: 'nrs',
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation('B (HOLD), F 3 (HOLD)', game.buttonLayout, {
            profile: 'nrs',
        });

        render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" />);

        const heldBack = screen.getByRole('img', { name: 'Hold Back' });
        expect(heldBack.getAttribute('class')).toContain('motion-icon--hold');
        expect(
            screen.getByRole('img', { name: 'Hold Button 3, Attack 3' }),
        ).not.toBeNull();
        expect(screen.getByText('Hold')).not.toBeNull();
        expect(screen.queryByText('H')).toBeNull();
        expect(
            screen.queryByRole('img', { name: '(hold), Hold the preceding input' }),
        ).toBeNull();
    });

    it('keeps Tekken neutral on the direction color within a button group', () => {
        const game: Game = {
            id: 'tekken-neutral-color',
            name: 'Tekken 7',
            notationProfile: 'tekken',
            buttonLayout: ['1', '2', '3', '4'],
            buttonColors: { '4': '#123456' },
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation('U/F N 4', game.buttonLayout, {
            profile: 'tekken',
        });

        const { rerender } = render(
            <ComboDisplay tokens={tokens} game={game} mode="visual-icons" />,
        );

        const neutralStar = screen.getByRole('img', { name: 'Neutral' });
        expect(neutralStar.querySelector('path')?.getAttribute('fill')).toContain(
            'oklch(from #fff ',
        );

        rerender(<ComboDisplay tokens={tokens} game={game} mode="colored-text" />);
        expect(screen.getByText('N').getAttribute('style')).toContain(
            'oklch(from #fff ',
        );
    });

    it('supports Tekken 8 explicit and Tekken 7 comma move boundaries', () => {
        const game: Game = {
            id: 'tekken-separators',
            name: 'Tekken 8',
            notationProfile: 'tekken',
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const explicitBoundaries = ['►', '>', '→', '»'];
        const firstTekken8Combo = parseComboNotation(
            `WS1,2 ${explicitBoundaries[0]} uf1 ${explicitBoundaries[0]} f2,3`,
            game.buttonLayout,
            { profile: 'tekken' },
        );
        const { rerender } = render(
            <ComboDisplay
                tokens={firstTekken8Combo}
                game={game}
                mode="visual-icons"
            />,
        );

        for (const boundary of explicitBoundaries) {
            const tekken8Combo = parseComboNotation(
                `WS1,2 ${boundary} uf1 ${boundary} f2,3`,
                game.buttonLayout,
                { profile: 'tekken' },
            );
            rerender(
                <ComboDisplay
                    tokens={tekken8Combo}
                    game={game}
                    mode="visual-icons"
                />,
            );

            expect(screen.getAllByRole('img', { name: 'Move boundary' })).toHaveLength(2);
            expect(screen.queryByText(',')).toBeNull();
        }

        const tekken7Combo = parseComboNotation(
            'd d/f f 1 , U/F N 4 , d d/f f 1 , f 1 , d d/f f 1 , f 3 2 , f f f 2 3 W! , d d/f f 2+3 , SSR f 2+3',
            game.buttonLayout,
            { profile: 'tekken' },
        );
        rerender(
            <ComboDisplay tokens={tekken7Combo} game={game} mode="visual-icons" />,
        );

        expect(screen.getAllByRole('img', { name: 'Move boundary' })).toHaveLength(8);
        expect(screen.queryByText(',')).toBeNull();
    });

    it.each([
        { profile: 'nrs', notation: 'F22, DB2 > F1+2', boundaries: 2 },
        { profile: 'tekken', notation: 'WS1,2 ► uf1 → f2,3', boundaries: 2 },
        { profile: 'tekken', notation: 'f,N,D/F+2', boundaries: 2 },
    ] as const)('keeps $profile move boundaries in connected notation for $notation', ({ profile, notation, boundaries }) => {
        const game: Game = {
            id: profile,
            name: profile,
            notationProfile: profile,
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation(notation, game.buttonLayout, { profile });
        const { container } = render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" iconSeparatorStyle="connected" />);
        expect(container.querySelectorAll('.combo-connected-tile')).toHaveLength(boundaries + 1);
        expect(screen.getAllByRole('img', { name: 'Move boundary' })).toHaveLength(boundaries);
        expect(screen.getAllByRole('img', { name: /Button 2/ }).length).toBeGreaterThan(0);
    });

    it('keeps Tekken 7 input spacing readable in colored text', () => {
        const game: Game = {
            id: 'tekken-7-spacing',
            name: 'Tekken 7',
            notationProfile: 'tekken',
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const notation = 'd d/f f 1 , U/F N 4';
        const tokens = parseComboNotation(notation, game.buttonLayout, {
            profile: 'tekken',
        });

        const { container } = render(
            <ComboDisplay tokens={tokens} game={game} mode="colored-text" />,
        );

        expect(container.textContent).toBe(notation);
        expect(container.querySelectorAll('.whitespace-pre').length).toBeGreaterThan(0);
    });

    it('preserves raw NRS community notation and spacing in colored-text mode', () => {
        const game: Game = {
            id: 'mk11',
            name: 'Mortal Kombat 11',
            notationProfile: 'nrs',
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const notation = 'F 2 2 D B 2 ex, B K, (AIR) 1 2 2';
        const tokens = parseComboNotation(notation, game.buttonLayout, {
            profile: 'nrs',
        });

        const { container } = render(
            <ComboDisplay tokens={tokens} game={game} mode="colored-text" />,
        );

        expect(container.textContent).toBe(notation);
        expect(screen.getByText('ex')).not.toBeNull();
        expect(screen.queryByText('EX')).toBeNull();
        expect(container.querySelectorAll('.whitespace-pre').length).toBeGreaterThan(0);
    });

    it('keeps unknown NRS stance names visible in icon mode', () => {
        const game: Game = {
            id: 'future-nrs-game',
            name: 'Future NRS-style Game',
            notationProfile: 'nrs',
            buttonLayout: ['1', '2', '3', '4'],
            createdAt: 1,
            updatedAt: 1,
        };
        const tokens = parseComboNotation('SENTO STANCE 4', game.buttonLayout, {
            profile: 'nrs',
        });

        render(<ComboDisplay tokens={tokens} game={game} mode="visual-icons" />);

        expect(screen.getByText('SENTO STANCE')).not.toBeNull();
        expect(
            screen.getByRole('img', { name: 'Button 4, Attack 4' }),
        ).not.toBeNull();
    });
});
