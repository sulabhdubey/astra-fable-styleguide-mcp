import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

test('Astro SVG optimization preserves the styling of the selected element', () => {
  const astro = createRequire(import.meta.resolve('astro'));
  const { optimize } = astro('svgo');
  const { data } = optimize('<svg xmlns="http://www.w3.org/2000/svg"><style>g > path.active{fill:red}</style><g><path class="active" d="M0 0H5V5Z"/><path d="M0 0H3V3Z"/></g></svg>', {plugins:['inlineStyles']});
  assert.match(data, /<path[^>]*style="fill:red"/);
  assert.equal(data.match(/fill:red/g)?.length, 1);
  assert.match(data, /<path d="M0 0H3V3Z"\s*\/>/);
});
