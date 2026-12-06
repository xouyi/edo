import { expect, test } from 'bun:test'
import { rewriteAssetLinks } from '../app/utils/markdown'

test('rewrites assets/ images and links, skips code fences and other paths', () => {
  const base = '/api/app/asset/p/l/2'
  const src = ['![a](assets/flow.png)', '![b](./assets/x.svg)', '[c](https://x.io/assets/z.png)', '```', '![d](assets/in-code.png)', '```', '[e](html/demo.html)'].join('\n')
  const out = rewriteAssetLinks(src, base).split('\n')
  expect(out[0]).toBe('![a](/api/app/asset/p/l/2/assets/flow.png)')
  expect(out[1]).toBe('![b](/api/app/asset/p/l/2/assets/x.svg)')
  expect(out[2]).toBe('[c](https://x.io/assets/z.png)')
  expect(out[4]).toBe('![d](assets/in-code.png)')
  expect(out[6]).toBe('[e](html/demo.html)')
})
