import type { WrappedSceneKind } from '@/lib/wrapped';
import { type Colors, space } from '@/theme';

/** Room the story header takes above every scene, under the top safe area. */
export const STORY_TOP_SPACE = space['1200'] * 2;
/** Room the Share / Done buttons take above the bottom safe area. */
export const STORY_ACTIONS_SPACE = space['1200'] * 2 + space['400'];

/** Brand colors a scene or shape can use. Resolved from theme tokens. */
export type WrappedColor = 'navy' | 'blue' | 'orange' | 'green' | 'yellow' | 'pink' | 'white';
/** Text sits in navy or white on every scene background. */
export type WrappedInk = 'navy' | 'white';

export function surfaceColor(colors: Colors, key: WrappedColor): string {
  switch (key) {
    case 'navy':
      return colors.surface.saseBlue.secondary;
    case 'blue':
      return colors.surface.saseBlue.primary;
    case 'orange':
      return colors.surface.accent.primary;
    case 'green':
      return colors.surface.accent.secondary;
    case 'yellow':
      return colors.surface.accent.tertiary;
    case 'pink':
      return colors.surface.accent.quaternary;
    case 'white':
      return colors.surface.media.light;
  }
}

export function inkColor(colors: Colors, key: WrappedInk): string {
  return key === 'navy' ? colors.content.onSaseBlue.primary : colors.content.onMedia.primary;
}

/** The ink to use on top of a surface color (cards, stickers, tiles). */
export function inkOn(key: WrappedColor): WrappedInk {
  return key === 'navy' || key === 'orange' ? 'white' : 'navy';
}

export const SHAPES = ['orb', 'pill', 'ring', 'star', 'sparkles', 'bubbles', 'flask'] as const;
export type ShapeId = (typeof SHAPES)[number];

/**
 * Where a shape sits in a scene. `x`/`y` place its center as a fraction of
 * the screen's width and height, `size` is a fraction of the screen width.
 * Shapes a scene doesn't use drift off an edge (opacity 0) instead of
 * vanishing, so every move between scenes reads as one continuous motion.
 */
export interface ShapePose {
  x: number;
  y: number;
  size: number;
  rotate: number;
  color: WrappedColor;
  opacity: number;
}

export interface SceneLook {
  background: WrappedColor;
  ink: WrappedInk;
  shapes: Record<ShapeId, ShapePose>;
}

const pose = (
  x: number,
  y: number,
  size: number,
  rotate: number,
  color: WrappedColor,
  opacity = 1,
): ShapePose => ({ x, y, size, rotate, color, opacity });

export const SCENE_LOOKS: Record<WrappedSceneKind, SceneLook> = {
  intro: {
    background: 'navy',
    ink: 'white',
    shapes: {
      orb: pose(0.92, 0.08, 0.82, 0, 'blue'),
      pill: pose(0.18, 0.86, 0.9, -20, 'orange'),
      ring: pose(0.06, 1.0, 0.58, 0, 'pink'),
      star: pose(1.2, 0.5, 0.12, 0, 'yellow', 0),
      sparkles: pose(0.82, 0.74, 0.3, 0, 'yellow'),
      bubbles: pose(1.25, 0.35, 0.5, 0, 'blue', 0),
      flask: pose(0.86, 0.1, 0.3, 0, 'navy', 0.3),
    },
  },
  events: {
    background: 'orange',
    ink: 'white',
    shapes: {
      orb: pose(0.04, 1.02, 0.62, 0, 'pink'),
      pill: pose(1.25, 0.2, 0.6, 30, 'navy', 0),
      ring: pose(0.96, 0.88, 0.8, 0, 'yellow'),
      star: pose(0.84, 0.29, 0.13, -10, 'navy'),
      sparkles: pose(0.86, 0.36, 0.22, 0, 'navy'),
      bubbles: pose(1.25, 0.6, 0.5, 0, 'white', 0),
      flask: pose(1.2, 0.1, 0.3, 0, 'navy', 0),
    },
  },
  topType: {
    background: 'pink',
    ink: 'navy',
    shapes: {
      orb: pose(0.92, 0.96, 0.66, 0, 'yellow'),
      pill: pose(-0.3, 0.6, 0.6, -30, 'navy', 0),
      ring: pose(1.25, 0.9, 0.7, 0, 'yellow', 0),
      star: pose(1.2, 0.2, 0.12, 0, 'white', 0),
      sparkles: pose(0.84, 0.7, 0.22, 0, 'white'),
      bubbles: pose(0.08, 0.94, 0.62, 0, 'navy', 0.35),
      flask: pose(1.2, 0.5, 0.3, 0, 'navy', 0),
    },
  },
  programs: {
    background: 'white',
    ink: 'navy',
    shapes: {
      orb: pose(1.25, 0.95, 0.6, 0, 'yellow', 0),
      pill: pose(-0.3, 0.3, 0.6, -20, 'orange', 0),
      ring: pose(-0.3, 0.9, 0.6, 0, 'pink', 0),
      star: pose(1.2, 0.4, 0.12, 0, 'yellow', 0),
      sparkles: pose(0.82, 0.4, 0.22, 0, 'yellow'),
      bubbles: pose(0.78, 0.92, 0.66, 0, 'blue', 0.6),
      flask: pose(1.2, 0.2, 0.3, 0, 'navy', 0),
    },
  },
  firstEvent: {
    background: 'green',
    ink: 'navy',
    shapes: {
      orb: pose(1.25, 0.1, 0.6, 0, 'white', 0),
      pill: pose(0.64, 0.98, 0.95, -14, 'yellow'),
      ring: pose(-0.3, 0.2, 0.6, 0, 'white', 0),
      star: pose(1.2, 0.6, 0.12, 0, 'white', 0),
      sparkles: pose(1.2, 0.4, 0.22, 0, 'white', 0),
      bubbles: pose(0.9, 0.88, 0.5, 0, 'white', 0.7),
      flask: pose(1.2, 0.8, 0.3, 0, 'navy', 0),
    },
  },
  attendance: {
    background: 'yellow',
    ink: 'navy',
    shapes: {
      orb: pose(0.98, 0.04, 0.66, 0, 'orange'),
      pill: pose(1.3, 0.7, 0.6, 10, 'orange', 0),
      ring: pose(-0.3, 0.6, 0.6, 0, 'pink', 0),
      star: pose(0.76, 0.44, 0.12, 15, 'pink'),
      sparkles: pose(0.82, 0.5, 0.22, 0, 'pink'),
      bubbles: pose(-0.3, 0.9, 0.5, 0, 'navy', 0),
      flask: pose(1.2, 0.5, 0.3, 0, 'navy', 0),
    },
  },
  persona: {
    background: 'blue',
    ink: 'navy',
    shapes: {
      orb: pose(0.5, 0.25, 0.52, 0, 'navy'),
      pill: pose(0.62, 1.0, 0.9, -14, 'pink'),
      ring: pose(-0.3, 0.7, 0.6, 0, 'yellow', 0),
      // The persona's character sits on the orb instead (see PersonaScene).
      star: pose(0.86, 0.36, 0.12, 15, 'yellow'),
      sparkles: pose(0.14, 0.36, 0.16, 0, 'navy'),
      bubbles: pose(0.9, 0.6, 0.46, 0, 'white', 0.8),
      flask: pose(1.2, 0.5, 0.3, 0, 'navy', 0),
    },
  },
  summary: {
    background: 'navy',
    ink: 'white',
    shapes: {
      orb: pose(0.94, 0.82, 0.8, 0, 'blue', 0.6),
      pill: pose(-0.3, 0.9, 0.6, 0, 'orange', 0),
      ring: pose(-0.3, 0.3, 0.6, 0, 'pink', 0),
      star: pose(1.2, 0.3, 0.12, 0, 'yellow', 0),
      sparkles: pose(0.1, 0.84, 0.18, 0, 'yellow'),
      bubbles: pose(0.08, 0.82, 0.5, 0, 'blue', 0.5),
      flask: pose(1.2, 0.2, 0.3, 0, 'white', 0),
    },
  },
  empty: {
    background: 'blue',
    ink: 'navy',
    shapes: {
      orb: pose(0.9, 0.12, 0.6, 0, 'navy'),
      pill: pose(0.2, 0.9, 0.9, -18, 'yellow'),
      ring: pose(-0.3, 0.6, 0.6, 0, 'pink', 0),
      star: pose(0.82, 0.62, 0.12, 0, 'white'),
      sparkles: pose(0.84, 0.66, 0.22, 0, 'white'),
      bubbles: pose(1.25, 0.4, 0.5, 0, 'white', 0),
      flask: pose(0.9, 0.13, 0.26, 0, 'white', 0.5),
    },
  },
};
