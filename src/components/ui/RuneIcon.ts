import { h } from 'vue';
import type { FunctionalComponent } from 'vue';

// The talent rune (docs/mockups/talent-points.html, Runes): a carved stone with its
// mark. Lucide has no rune, so it's drawn here in Lucide's line style, taking the
// same size and stroke-width props so StatIcon can use it like any other icon.
const RuneIcon: FunctionalComponent<{ size?: number | string; strokeWidth?: number | string }> = (props) =>
  h(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      width: props.size ?? 24,
      height: props.size ?? 24,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': props.strokeWidth ?? 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      class: 'lucide lucide-rune',
    },
    [h('path', { d: 'M12 2 20 6.5v11L12 22l-8-4.5v-11Z' }), h('path', { d: 'M10 7v10' }), h('path', { d: 'm10 7 4 2.5-4 2.5 4 4' })],
  );
RuneIcon.props = ['size', 'strokeWidth'];

export default RuneIcon;
