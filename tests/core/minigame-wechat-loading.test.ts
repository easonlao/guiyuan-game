import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  P1_HD_ATLAS_PATH,
  P1_HD_ATLAS_SIZE,
  P2_HD_ATLAS_PATH,
  P2_HD_ATLAS_SIZE,
} from '../../src/minigame/character-sprite.js';
import {
  BATTLE_BG_PATH,
  BATTLE_BG_SIZE,
  CharacterImageDimensions,
  WechatCharacterFileSystem,
  WechatCharacterImage,
} from '../../src/minigame/character-atlas-loader.js';

const packagedEntry = readFileSync(new URL('../../minigame/game.js', import.meta.url), 'utf8');
const HD_SPECS = [
  {
    player: 'P1',
    path: P1_HD_ATLAS_PATH,
    cachePath: 'guiyuan-p1-hd.png',
    size: { width: P1_HD_ATLAS_SIZE.width, height: P1_HD_ATLAS_SIZE.height },
  },
  {
    player: 'P2',
    path: P2_HD_ATLAS_PATH,
    cachePath: 'guiyuan-p2-hd.png',
    size: { width: P2_HD_ATLAS_SIZE.width, height: P2_HD_ATLAS_SIZE.height },
  },
] as const;

type DimensionsResolver =
  | CharacterImageDimensions
  | ((requestedSource: string) => CharacterImageDimensions);

/** Execute the actual delivered entry; image decoding stays pending until the test triggers onload. */
function startWechat(
  dimensions: DimensionsResolver = {},
  options: {
    fs?: WechatCharacterFileSystem;
    userDataPath?: string;
    autoCacheLoad?: boolean;
    throwAfterCacheLoad?: boolean;
    menuBottom?: number;
    menuThrows?: boolean;
  } = {},
) {
  const draws: unknown[][] = [];
  const texts: { text: string; y: number }[] = [];
  const logs: { level: string; args: unknown[] }[] = [];
  const schedule = { frame: undefined as ((timestamp: number) => void) | undefined };
  let source = '';
  const images: WechatCharacterImage[] = [];
  const bgImages: WechatCharacterImage[] = [];
  const callbacksBeforeSource: boolean[] = [];
  const makeImage = (): WechatCharacterImage => {
    let requestedSource = '';
    const image = {
      ...(typeof dimensions === 'function' ? {} : dimensions),
      onload: null as (() => void) | null,
      onerror: null as ((error: unknown) => void) | null,
      get src(): string {
        return requestedSource;
      },
      set src(value: string) {
        requestedSource = value;
        source = value;
        if (value === BATTLE_BG_PATH) {
          const idx = images.indexOf(image);
          if (idx >= 0) images.splice(idx, 1);
          bgImages.push(image);
        }
        if (typeof dimensions === 'function') {
          Object.assign(image, dimensions(value));
        }
        if (value !== BATTLE_BG_PATH) {
          callbacksBeforeSource.push(
            typeof image.onload === 'function' && typeof image.onerror === 'function',
          );
        }
        if (
          options.autoCacheLoad &&
          value !== BATTLE_BG_PATH &&
          value !== P1_HD_ATLAS_PATH &&
          value !== P2_HD_ATLAS_PATH
        ) {
          image.onload?.();
          if (options.throwAfterCacheLoad)
            throw new Error('source setter threw after successful decoding');
        }
      },
    };
    images.push(image);
    return image;
  };
  const canvasContext = new Proxy<Record<PropertyKey, unknown>>(
    {},
    {
      get(target, key) {
        if (key in target) return target[key];
        if (key === 'fillText')
          return (text: string, _x: number, y: number) => texts.push({ text, y });
        if (key === 'drawImage') return (...args: unknown[]) => draws.push(args);
        if (key === 'createRadialGradient' || key === 'createLinearGradient') {
          return () => ({ addColorStop() {} });
        }
        if (key === 'measureText') return () => ({ width: 12 });
        return () => {};
      },
      set(target, key, value) {
        target[key] = value;
        return true;
      },
    },
  );
  runInNewContext(packagedEntry, {
    wx: {
      createCanvas: () => ({ getContext: () => canvasContext }),
      createImage: makeImage,
      ...(options.fs ? { getFileSystemManager: () => options.fs } : {}),
      ...(options.userDataPath ? { env: { USER_DATA_PATH: options.userDataPath } } : {}),
      getMenuButtonBoundingClientRect: () => {
        if (options.menuThrows) throw new Error('unsupported');
        return { bottom: options.menuBottom };
      },
      getSystemInfoSync: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2 }),
      onTouchStart() {},
      onTouchEnd() {},
    },
    console: Object.fromEntries(
      ['log', 'warn', 'error'].map((level) => [
        level,
        (...args: unknown[]) => logs.push({ level, args }),
      ]),
    ),
    requestAnimationFrame(callback: (timestamp: number) => void) {
      schedule.frame = callback;
    },
    Date,
  });
  return {
    image: images[0],
    images,
    bgImages,
    callbacksBeforeSource,
    draws,
    texts,
    logs,
    source,
    renderNext: () => schedule.frame?.(16),
  };
}

function mockFileSystem() {
  const reads: Parameters<WechatCharacterFileSystem['readFile']>[0][] = [];
  const writes: Parameters<WechatCharacterFileSystem['writeFile']>[0][] = [];
  const fs: WechatCharacterFileSystem = {
    readFile: (options) => {
      reads.push(options);
    },
    writeFile: (options) => {
      writes.push(options);
    },
  };
  return { fs, reads, writes };
}

const p1Png = readFileSync(new URL(`../../minigame/${P1_HD_ATLAS_PATH}`, import.meta.url));
const p2Png = readFileSync(new URL(`../../minigame/${P2_HD_ATLAS_PATH}`, import.meta.url));
const pngDataFor = (path: string): ArrayBuffer =>
  Uint8Array.from(path === P1_HD_ATLAS_PATH ? p1Png : p2Png).buffer;
const sizeFor = (src: string): CharacterImageDimensions =>
  src.includes('p1') || src.includes(P1_HD_ATLAS_PATH) ? HD_SPECS[0].size : HD_SPECS[1].size;

describe('Delivered WeChat character loading', () => {
  it('keeps procedural characters until asynchronous decoding succeeds', () => {
    const host = startWechat(sizeFor);
    expect(host.images.map((img) => img.src)).toEqual([P1_HD_ATLAS_PATH, P2_HD_ATLAS_PATH]);
    expect(host.draws).toHaveLength(0);
    host.renderNext();
    expect(host.draws).toHaveLength(0);
    host.images[0].onload?.();
    host.renderNext();
    expect(host.draws).toHaveLength(1);
    expect(host.draws[0][0]).toBe(host.images[0]);
    host.images[1].onload?.();
    host.renderNext();
    expect(host.draws).toHaveLength(3);
    expect(host.draws.slice(1).map((args) => args[0])).toEqual([host.images[0], host.images[1]]);
  });

  it.each([
    {
      makeDimensions: (src: string) => sizeFor(src),
      source: 'reported',
    },
    {
      makeDimensions: (src: string) => {
        const s = sizeFor(src);
        return { width: 96, height: 96, naturalWidth: s.width, naturalHeight: s.height };
      },
      source: 'natural',
    },
    {
      makeDimensions: (src: string) => {
        const s = sizeFor(src);
        return { width: s.width, height: s.height, naturalWidth: 0, naturalHeight: 0 };
      },
      source: 'reported',
    },
    {
      makeDimensions: (src: string) => {
        const s = sizeFor(src);
        return { width: 0, height: 0, naturalWidth: s.width, naturalHeight: s.height };
      },
      source: 'natural',
    },
    { makeDimensions: () => ({ width: 0, height: 0 }), source: 'packaged' },
    { makeDimensions: () => ({}), source: 'packaged' },
  ])('uses $source dimensions after successful decoding', ({ makeDimensions, source }) => {
    const host = startWechat(makeDimensions);
    expect(host.draws).toHaveLength(0);
    host.images[0].onload?.();
    host.images[1].onload?.();
    host.renderNext();
    expect(host.draws).toHaveLength(2);
    // 切格尺寸由解析出的图集尺寸决定：P1 1752/6 × 1280/5 = 292×256，P2 1494/6 → 249×256。
    // 旧实现靠一条调试日志报这件事，日志已删，改看 `drawImage` 的 sw / sh（args[3] / args[4]）。
    // `packaged` 分支用的是打包声明尺寸（与 PNG 头一致），所以落到同一套切格。
    const cellSizes = host.draws.map((args) => [args[3], args[4]]);
    expect(cellSizes).toEqual([
      [292, 256],
      [249, 256],
    ]);
    expect(host.logs.filter((log) => log.level === 'warn')).toHaveLength(
      source === 'packaged' ? 2 : 0,
    );
  });

  it('reports the host error and path without drawing the undecoded image', () => {
    const host = startWechat(sizeFor);
    host.images[0].onerror?.({ errMsg: 'load image fail: file not found' });
    host.images[1].onerror?.({ errMsg: 'load image fail: file not found' });
    host.renderNext();
    expect(host.draws).toHaveLength(0);
    expect(host.logs.filter((log) => log.level === 'error').map((log) => log.args)).toEqual([
      [
        '[Guiyuan] 人物图集加载失败',
        { path: P1_HD_ATLAS_PATH, reason: 'load image fail: file not found' },
      ],
      [
        '[Guiyuan] 人物图集加载失败',
        { path: P2_HD_ATLAS_PATH, reason: 'load image fail: file not found' },
      ],
    ]);
    expect(host.logs.some((log) => log.args[0] === '[Guiyuan] 人物图集加载成功')).toBe(false);
  });

  it('explicitly includes the real RGBA PNGs and keeps fallback dimensions consistent with their headers', () => {
    const project = JSON.parse(
      readFileSync(new URL('../../minigame/project.config.json', import.meta.url), 'utf8'),
    );
    for (const spec of HD_SPECS) {
      expect(project.packOptions.include).toContainEqual({
        type: 'file',
        value: spec.path,
      });
      const png = readFileSync(new URL(`../../minigame/${spec.path}`, import.meta.url));
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(png.subarray(12, 16).toString('ascii')).toBe('IHDR');
      expect(png.readUInt32BE(16)).toBe(spec.size.width);
      expect(png.readUInt32BE(20)).toBe(spec.size.height);
      expect(png[25]).toBe(6); // PNG color type 6: RGBA.
    }
  });
});

describe('Delivered WeChat cache-first loading', () => {
  it('prepares and decodes the cache first without a package image attempt or any errors', () => {
    const files = mockFileSystem();
    const host = startWechat(sizeFor, { fs: files.fs, userDataPath: 'http://usr/' });
    expect(files.reads.map((r) => r.filePath)).toEqual([P1_HD_ATLAS_PATH, P2_HD_ATLAS_PATH]);
    expect(host.images).toHaveLength(0);
    host.renderNext();
    expect(host.draws).toHaveLength(0);
    for (const [index, spec] of HD_SPECS.entries()) {
      const data = pngDataFor(spec.path);
      files.reads[index].success({ data });
      files.reads[index].success({ data });
      expect(files.writes[index].filePath).toBe(`http://usr/${spec.cachePath}`);
      expect(files.writes[index].data).toBe(data);
    }
    expect(files.writes).toHaveLength(2);
    expect(host.images).toHaveLength(0);
    files.writes[0].success();
    files.writes[0].success();
    files.writes[1].success();
    files.writes[1].success();
    expect(host.images.map((image) => image.src)).toEqual([
      'http://usr/guiyuan-p1-hd.png',
      'http://usr/guiyuan-p2-hd.png',
    ]);
    host.renderNext();
    expect(host.draws).toHaveLength(0);
    host.images[0].onload?.();
    host.images[1].onload?.();
    host.renderNext();
    expect(host.draws).toHaveLength(2);
    expect(host.draws.map((args) => args[0])).toEqual([host.images[0], host.images[1]]);
    expect(host.logs.filter((log) => log.level === 'error')).toEqual([]);
    expect(host.callbacksBeforeSource).toEqual([true, true]);
    expect(host.images.every((img) => img.onerror === null)).toBe(true);
    // 读取字节数 / PNG magic / 缓存写入这些调试日志全部不进产物：只在失败时留 warn。
    expect(
      host.logs.filter((log) => log.level === 'log' && String(log.args[0]).includes('人物图集')),
    ).toEqual([]);
  });

  it('falls back once after a read failure and warns without reporting an error on eventual success', () => {
    const files = mockFileSystem();
    const host = startWechat(sizeFor, { fs: files.fs, userDataPath: '/wx-data' });
    files.reads[0].fail({ errMsg: 'readFile:fail no such file' });
    files.reads[0].success({ data: pngDataFor(P1_HD_ATLAS_PATH) }); // Late read callbacks cannot start a cache image.
    files.reads[1].fail({ errMsg: 'readFile:fail no such file' });
    files.reads[1].success({ data: pngDataFor(P2_HD_ATLAS_PATH) });
    expect(files.writes).toHaveLength(0);
    expect(host.images.map((image) => image.src)).toEqual([P1_HD_ATLAS_PATH, P2_HD_ATLAS_PATH]);
    host.images[0].onload?.();
    host.images[1].onload?.();
    host.renderNext();
    expect(host.draws).toHaveLength(2);
    expect(host.logs.filter((log) => log.level === 'error')).toHaveLength(0);
    expect(host.logs.find((log) => log.level === 'warn')?.args[1]).toEqual({
      path: P1_HD_ATLAS_PATH,
      reason: 'readFile:fail no such file',
    });
  });

  it('uses a direct image after cache-write failure with only a recoverable warning', () => {
    const files = mockFileSystem();
    const host = startWechat(sizeFor, { fs: files.fs, userDataPath: '/wx-data' });
    files.reads[0].success({ data: pngDataFor(P1_HD_ATLAS_PATH) });
    files.reads[1].success({ data: pngDataFor(P2_HD_ATLAS_PATH) });
    files.writes[0].fail({ errMsg: 'writeFile:fail quota exceeded' });
    files.writes[0].success();
    files.writes[1].fail({ errMsg: 'writeFile:fail quota exceeded' });
    files.writes[1].success();
    expect(host.images.map((image) => image.src)).toEqual([P1_HD_ATLAS_PATH, P2_HD_ATLAS_PATH]);
    host.images[0].onload?.();
    host.images[1].onload?.();
    host.renderNext();
    expect(host.draws).toHaveLength(2);
    expect(host.logs.filter((log) => log.level === 'error')).toHaveLength(0);
    expect(host.logs.find((log) => log.level === 'warn')?.args[1]).toEqual({
      path: '/wx-data/guiyuan-p1-hd.png',
      reason: 'writeFile:fail quota exceeded',
    });
  });

  it('uses one direct fallback after cache decoding fails, ignoring stale and duplicated callbacks', () => {
    const files = mockFileSystem();
    const host = startWechat(sizeFor, { fs: files.fs, userDataPath: '/wx-data' });
    files.reads[0].success({ data: pngDataFor(P1_HD_ATLAS_PATH) });
    files.reads[1].success({ data: pngDataFor(P2_HD_ATLAS_PATH) });
    files.writes[0].success();
    files.writes[1].success();
    const staleLoad = host.images[0].onload;
    const staleError = host.images[0].onerror;
    host.images[0].onerror?.({ error: { message: 'cache decode failed' } });
    host.images[1].onerror?.({ error: { message: 'cache decode failed' } });
    files.writes[0].success();
    files.writes[1].success();
    host.images[2].onload?.();
    host.images[3].onload?.();
    staleLoad?.();
    staleError?.({ message: 'duplicate callback' });
    host.renderNext();
    expect(host.images.map((image) => image.src)).toEqual([
      '/wx-data/guiyuan-p1-hd.png',
      '/wx-data/guiyuan-p2-hd.png',
      P1_HD_ATLAS_PATH,
      P2_HD_ATLAS_PATH,
    ]);
    expect(host.draws).toHaveLength(2);
    expect(host.draws.map((args) => args[0])).toEqual([host.images[2], host.images[3]]);
    expect(host.logs.filter((log) => log.level === 'error')).toHaveLength(0);
    expect(host.logs.find((log) => log.level === 'warn')?.args[1]).toEqual({
      path: '/wx-data/guiyuan-p1-hd.png',
      reason: 'cache decode failed',
    });
  });

  it('keeps a final decode failure visible after all viable image paths have failed', () => {
    const files = mockFileSystem();
    const host = startWechat(sizeFor, { fs: files.fs, userDataPath: '/wx-data' });
    files.reads[0].success({ data: pngDataFor(P1_HD_ATLAS_PATH) });
    files.reads[1].success({ data: pngDataFor(P2_HD_ATLAS_PATH) });
    files.writes[0].success();
    files.writes[1].success();
    host.images[0].onerror?.({ type: 'error', detail: { errMsg: 'cache decode failed' } });
    host.images[1].onerror?.({ type: 'error', detail: { errMsg: 'cache decode failed' } });
    host.images[2].onerror?.({ errMsg: 'package decode failed' });
    host.images[3].onerror?.({ errMsg: 'package decode failed' });
    host.renderNext();
    expect(host.draws).toHaveLength(0);
    expect(host.images).toHaveLength(4);
    expect(files.reads).toHaveLength(2);
    expect(files.writes).toHaveLength(2);
    expect(host.logs.filter((log) => log.level === 'error')).toEqual([
      {
        level: 'error',
        args: [
          '[Guiyuan] 人物图集加载失败',
          {
            path: P1_HD_ATLAS_PATH,
            reason: 'package decode failed',
          },
        ],
      },
      {
        level: 'error',
        args: [
          '[Guiyuan] 人物图集加载失败',
          {
            path: P2_HD_ATLAS_PATH,
            reason: 'package decode failed',
          },
        ],
      },
    ]);
  });

  it('loads directly without warnings on hosts lacking cache APIs or the user directory', () => {
    const files = mockFileSystem();
    const host = startWechat(sizeFor, { fs: files.fs });
    expect(host.images.map((image) => image.src)).toEqual([P1_HD_ATLAS_PATH, P2_HD_ATLAS_PATH]);
    host.images[0].onload?.();
    host.images[1].onload?.();
    host.renderNext();
    expect(files.reads).toHaveLength(0);
    expect(files.writes).toHaveLength(0);
    expect(host.draws).toHaveLength(2);
    expect(host.logs.filter((log) => log.level !== 'log')).toHaveLength(0);
  });

  it('does not cache invalid PNG data and preserves the final direct decode error', () => {
    const files = mockFileSystem();
    const host = startWechat(sizeFor, { fs: files.fs, userDataPath: '/wx-data' });
    files.reads[0].success({ data: new ArrayBuffer(40) });
    files.reads[1].success({ data: new ArrayBuffer(40) });
    expect(files.writes).toHaveLength(0);
    expect(host.images.map((image) => image.src)).toEqual([P1_HD_ATLAS_PATH, P2_HD_ATLAS_PATH]);
    expect(
      host.logs.some((log) => log.level === 'warn' && String(log.args[0]).includes('文件格式无效')),
    ).toBe(true);
    host.images[0].onerror?.({ message: 'invalid image' });
    host.images[1].onerror?.({ message: 'invalid image' });
    expect(
      host.logs.filter((log) => log.level === 'error' && String(log.args[0]).includes('加载失败')),
    ).toHaveLength(2);
  });

  it('handles synchronous read, write and cached-image load with handlers bound before src', () => {
    const fs: WechatCharacterFileSystem = {
      readFile(options) {
        options.success({ data: pngDataFor(options.filePath) });
      },
      writeFile(options) {
        options.success();
        options.success();
      },
    };
    const host = startWechat(sizeFor, {
      fs,
      userDataPath: '/wx-data',
      autoCacheLoad: true,
    });
    host.renderNext();
    expect(host.images.map((image) => image.src)).toEqual([
      '/wx-data/guiyuan-p1-hd.png',
      '/wx-data/guiyuan-p2-hd.png',
    ]);
    expect(host.draws).toHaveLength(4); // First init frame and next frame both draw the loaded pair.
    expect(host.callbacksBeforeSource).toEqual([true, true]);
    expect(host.logs.filter((log) => log.level === 'error')).toHaveLength(0);
  });

  it.each(['read', 'write'] as const)(
    'recovers from a synchronous %s exception through direct loading',
    (stage) => {
      const fs: WechatCharacterFileSystem = {
        readFile(options) {
          if (stage === 'read') throw new Error('read exception');
          options.success({ data: pngDataFor(options.filePath) });
        },
        writeFile() {
          throw new Error('write exception');
        },
      };
      const host = startWechat(sizeFor, { fs, userDataPath: '/wx-data' });
      expect(host.images.map((image) => image.src)).toEqual([P1_HD_ATLAS_PATH, P2_HD_ATLAS_PATH]);
      host.images[0].onload?.();
      host.images[1].onload?.();
      host.renderNext();
      expect(host.draws).toHaveLength(2);
      expect(host.logs.filter((log) => log.level === 'error')).toHaveLength(0);
      expect(host.logs.some((log) => log.level === 'warn')).toBe(true);
    },
  );
});

describe('Delivered WeChat capsule safe header', () => {
  it('starts the header below the native capsule while retaining board startup', () => {
    const host = startWechat({}, { menuBottom: 80 });
    host.renderNext();
    const brand = host.texts.find(({ text }) => text === '归元弈');
    expect(brand).toBeDefined();
    expect(brand!.y).toBeGreaterThan(80);
    expect(host.logs.some(({ level }) => level === 'error')).toBe(false);
  });
  it.each([{ menuBottom: NaN }, { menuBottom: 900 }, { menuThrows: true }])(
    'falls back safely for an unavailable or invalid capsule API: %j',
    (options) => {
      const host = startWechat({}, options);
      host.renderNext();
      const brand = host.texts.find(({ text }) => text === '归元弈');
      expect(brand).toBeDefined();
      expect(brand!.y).toBeLessThan(80);
      expect(host.logs.some(({ level }) => level === 'error')).toBe(false);
    },
  );
});

describe('Delivered WeChat battle background loading', () => {
  it('packages battle_bg.jpg, draws cover background after onload, and falls back cleanly on error', () => {
    const project = JSON.parse(
      readFileSync(new URL('../../minigame/project.config.json', import.meta.url), 'utf8'),
    );
    expect(project.packOptions.include).toContainEqual({
      type: 'file',
      value: BATTLE_BG_PATH,
    });

    const host = startWechat((src) => (src === BATTLE_BG_PATH ? BATTLE_BG_SIZE : sizeFor(src)));
    expect(host.bgImages).toHaveLength(1);
    expect(host.bgImages[0].src).toBe(BATTLE_BG_PATH);

    host.bgImages[0].onload?.();
    host.renderNext();
    expect(host.draws.some((args) => args[0] === host.bgImages[0])).toBe(true);

    const errHost = startWechat(sizeFor);
    errHost.bgImages[0].onerror?.({ errMsg: 'load fail' });
    errHost.renderNext();
    expect(errHost.draws.some((args) => args[0] === errHost.bgImages[0])).toBe(false);
    expect(errHost.logs.some(({ level }) => level === 'error')).toBe(false);
  });
});

describe('Delivered WeChat cache reuse', () => {
  it('缓存命中就跳过重写：不读包、不落盘，直接解码用户目录里的缓存', () => {
    const reads: string[] = [];
    const writes: string[] = [];
    const checked: string[] = [];
    const fs: WechatCharacterFileSystem = {
      access: (options) => {
        checked.push(options.path);
        options.success();
      },
      readFile: (options) => {
        reads.push(options.filePath);
      },
      writeFile: (options) => {
        writes.push(options.filePath);
      },
    };
    const host = startWechat(sizeFor, { fs, userDataPath: '/wx-data/' });
    // 每次启动无条件重写 1.4MB + 0.84MB 的旧行为就是这些计数不为空。
    expect(checked).toEqual(['/wx-data/guiyuan-p1-hd.png', '/wx-data/guiyuan-p2-hd.png']);
    expect(reads).toEqual([]);
    expect(writes).toEqual([]);
    expect(host.images.map((image) => image.src)).toEqual([
      '/wx-data/guiyuan-p1-hd.png',
      '/wx-data/guiyuan-p2-hd.png',
    ]);
    host.images[0].onload?.();
    host.images[1].onload?.();
    host.renderNext();
    expect(host.draws).toHaveLength(2);
    expect(host.logs.filter((log) => log.level !== 'log')).toEqual([]);
  });

  it('缓存缺失时照旧读包并只写一次缓存', () => {
    const reads: string[] = [];
    const writes: string[] = [];
    const fs: WechatCharacterFileSystem = {
      access: (options) => options.fail({ errMsg: 'access:fail no such file' }),
      readFile: (options) => {
        reads.push(options.filePath);
        options.success({ data: pngDataFor(options.filePath) });
      },
      writeFile: (options) => {
        writes.push(options.filePath);
        options.success();
      },
    };
    const host = startWechat(sizeFor, { fs, userDataPath: '/wx-data', autoCacheLoad: true });
    host.renderNext();
    expect(reads).toEqual([P1_HD_ATLAS_PATH, P2_HD_ATLAS_PATH]);
    expect(writes).toEqual(['/wx-data/guiyuan-p1-hd.png', '/wx-data/guiyuan-p2-hd.png']);
    expect(host.images.map((image) => image.src)).toEqual([
      '/wx-data/guiyuan-p1-hd.png',
      '/wx-data/guiyuan-p2-hd.png',
    ]);
    expect(host.logs.filter((log) => log.level === 'error')).toEqual([]);
  });
});
