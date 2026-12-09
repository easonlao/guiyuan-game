import { PlayerId } from '../core/types/domain.js';
import {
  CHARACTER_ATLAS_SIZE,
  CHARACTER_ATLAS_FRAMES,
  CHARACTER_ATLAS_PATH,
  CharacterSpriteAtlas,
  HD_ATLAS_COLUMNS,
  HD_ATLAS_ROWS,
  HdAnimatedAtlas,
  P1_HD_ATLAS_PATH,
  P1_HD_ATLAS_SIZE,
  P2_HD_ATLAS_PATH,
  P2_HD_ATLAS_SIZE,
} from './character-sprite.js';

/** Host image dimensions are inconsistent between browser and WeChat implementations. */
export interface CharacterImageDimensions {
  readonly width?: number;
  readonly height?: number;
  readonly naturalWidth?: number;
  readonly naturalHeight?: number;
}

/** Call only after the image's successful onload; known dimensions never bypass decoding. */
export function resolveLoadedCharacterDimensions(
  image: CharacterImageDimensions,
  fallbackSize: { readonly width: number; readonly height: number } = CHARACTER_ATLAS_SIZE,
): {
  width: number;
  height: number;
  source: 'natural' | 'reported' | 'packaged';
} {
  const valid = (value: number | undefined): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value > 0;
  if (valid(image.naturalWidth) && valid(image.naturalHeight)) {
    return { width: image.naturalWidth, height: image.naturalHeight, source: 'natural' };
  }
  if (valid(image.width) && valid(image.height)) {
    return { width: image.width, height: image.height, source: 'reported' };
  }
  return { width: fallbackSize.width, height: fallbackSize.height, source: 'packaged' };
}

export interface WechatCharacterImage extends CharacterImageDimensions {
  src: string;
  onload: (() => void) | null;
  onerror: ((error: unknown) => void) | null;
}

export interface WechatCharacterFileSystem {
  readFile(options: {
    filePath: string;
    success: (result: { data: ArrayBuffer | string }) => void;
    fail: (error: unknown) => void;
  }): void;
  writeFile(options: {
    filePath: string;
    data: ArrayBuffer;
    success: () => void;
    fail: (error: unknown) => void;
  }): void;
  /** 可选：查询缓存文件是否已存在（`wx.getFileSystemManager().access`）；缺失时每次启动照旧重写。 */
  access?(options: { path: string; success: () => void; fail: (error: unknown) => void }): void;
}

export interface WechatCharacterImageHost {
  createImage(): WechatCharacterImage;
  getFileSystemManager?: () => WechatCharacterFileSystem;
  env?: { USER_DATA_PATH?: string };
}

/** Native image loading may not retain the JavaScript wrapper; keep it until load or error. */
const pendingImages = new Set<WechatCharacterImage>();

/** Extract bounded error details without printing arbitrary host objects or file contents. */
function errorReason(error: unknown, depth = 0): string {
  if (typeof error === 'string' && error.length > 0) return error;
  if (error === null || typeof error !== 'object' || depth > 2) return '';
  const fields = error as Record<string, unknown>;
  const details = [fields.errMsg, fields.message, fields.type].filter(
    (value): value is string => typeof value === 'string' && value.length > 0,
  );
  for (const nested of [fields.error, fields.detail, fields.cause]) {
    const reason = errorReason(nested, depth + 1);
    if (reason) details.push(reason);
  }
  return [...new Set(details)].join('；');
}

type LoadedImageDimensions = ReturnType<typeof resolveLoadedCharacterDimensions>;

function loadWechatCacheFirstImage(
  host: WechatCharacterImageHost,
  assetPath: string,
  cacheName: string,
  fallbackSize: { readonly width: number; readonly height: number },
  onSuccess: (image: WechatCharacterImage, dimensions: LoadedImageDimensions) => void,
  onFailure: () => void,
): void {
  type Phase =
    | 'checking-cache'
    | 'reading'
    | 'writing'
    | 'cache-loading'
    | 'direct-loading'
    | 'done';
  let phase: Phase = 'reading';
  const diagnostic = (
    level: 'warn' | 'error',
    stage: string,
    path: string,
    error: unknown,
  ): void => {
    console[level](`[Guiyuan] 人物图集${stage}`, {
      path,
      reason: errorReason(error) || '宿主未提供错误详情',
    });
  };
  const useDirect = (stage?: string, path = assetPath, error?: unknown): void => {
    if (phase === 'direct-loading' || phase === 'done') return;
    if (stage) diagnostic('warn', stage, path, error);
    phase = 'direct-loading';
    loadImage(assetPath, 'direct-loading');
  };
  const loadImage = (path: string, expectedPhase: 'cache-loading' | 'direct-loading'): void => {
    const failed = (error: unknown): void => {
      if (phase !== expectedPhase) return;
      if (expectedPhase === 'cache-loading') {
        useDirect('缓存解码失败，尝试包内路径', path, error);
      } else {
        phase = 'done';
        onFailure();
        diagnostic('error', '加载失败', path, error);
      }
    };
    let image: WechatCharacterImage;
    try {
      image = host.createImage();
    } catch (error) {
      failed(error);
      return;
    }
    let settled = false;
    const finish = (): boolean => {
      if (settled) return false;
      settled = true;
      pendingImages.delete(image);
      image.onload = null;
      image.onerror = null;
      return phase === expectedPhase;
    };
    const fail = (error: unknown): void => {
      if (finish()) failed(error);
    };
    pendingImages.add(image);
    image.onload = () => {
      if (!finish()) return;
      phase = 'done';
      const dimensions = resolveLoadedCharacterDimensions(image, fallbackSize);
      if (dimensions.source === 'packaged') {
        console.warn('[Guiyuan] 人物图集 onload 未提供有效尺寸，采用已打包资源尺寸', {
          path,
          width: image.width,
          height: image.height,
          naturalWidth: image.naturalWidth,
          naturalHeight: image.naturalHeight,
        });
      }
      onSuccess(image, dimensions);
    };
    image.onerror = fail;
    try {
      image.src = path;
    } catch (error) {
      fail(error);
    }
  };

  const directory = host.env?.USER_DATA_PATH;
  if (typeof host.getFileSystemManager !== 'function' || !directory) {
    useDirect();
    return;
  }
  const cachedPath = `${directory.replace(/\/$/, '')}/${cacheName}`;

  const loadCached = (): void => {
    phase = 'cache-loading';
    loadImage(cachedPath, 'cache-loading');
  };

  /** 包内 PNG -> 校验签名 -> 写用户目录缓存 -> 解码缓存；任一步失败都退回直接加载包内资源。 */
  const prepareCache = (fs: WechatCharacterFileSystem): void => {
    phase = 'reading';
    try {
      fs.readFile({
        filePath: assetPath,
        fail: (error) => {
          if (phase === 'reading') useDirect('文件读取失败，尝试包内路径', assetPath, error);
        },
        success: ({ data }) => {
          if (phase !== 'reading') return;
          try {
            if (typeof data === 'string' || !data || typeof data.byteLength !== 'number') {
              useDirect('文件格式无效，尝试包内路径', assetPath, '读取结果不是二进制 ArrayBuffer');
              return;
            }
            const bytes = new Uint8Array(data);
            const magic = Array.from(bytes.subarray(0, 8))
              .map((byte) => byte.toString(16).padStart(2, '0'))
              .join('');
            if (bytes.byteLength < 33 || magic !== '89504e470d0a1a0a') {
              useDirect('文件格式无效，尝试包内路径', assetPath, 'PNG 签名或最小长度检查未通过');
              return;
            }
            phase = 'writing';
            fs.writeFile({
              filePath: cachedPath,
              data,
              fail: (error) => {
                if (phase === 'writing') useDirect('缓存写入失败，尝试包内路径', cachedPath, error);
              },
              success: () => {
                if (phase !== 'writing') return;
                loadCached();
              },
            });
          } catch (error) {
            if (phase === 'reading' || phase === 'writing')
              useDirect('缓存准备失败，尝试包内路径', assetPath, error);
          }
        },
      });
    } catch (error) {
      if (phase === 'reading') useDirect('文件读取失败，尝试包内路径', assetPath, error);
    }
  };

  try {
    const fs = host.getFileSystemManager();
    // 缓存已存在就不重写：省掉每次启动的读包、PNG 校验与 1.4MB + 0.84MB 落盘。
    if (typeof fs.access === 'function') {
      phase = 'checking-cache';
      fs.access({
        path: cachedPath,
        success: () => {
          if (phase === 'checking-cache') loadCached();
        },
        fail: () => {
          if (phase === 'checking-cache') prepareCache(fs);
        },
      });
      return;
    }
    prepareCache(fs);
  } catch (error) {
    if (phase === 'checking-cache' || phase === 'reading')
      useDirect('缓存准备失败，尝试包内路径', assetPath, error);
  }
}

/** Prefer the native cache path verified by WeChat; keep direct loading for other hosts. */
export function loadWechatCharacterAtlas(
  host: WechatCharacterImageHost,
  setAtlas: (atlas: CharacterSpriteAtlas | null) => void,
): void {
  loadWechatCacheFirstImage(
    host,
    CHARACTER_ATLAS_PATH,
    'guiyuan-characters.png',
    CHARACTER_ATLAS_SIZE,
    (image, dimensions) =>
      setAtlas({
        image: image as unknown as CanvasImageSource,
        width: dimensions.width,
        height: dimensions.height,
        frames: CHARACTER_ATLAS_FRAMES,
      }),
    () => setAtlas(null),
  );
}

function loadWechatHdAtlas(
  host: WechatCharacterImageHost,
  assetPath: string,
  cacheName: string,
  fallbackSize: { readonly width: number; readonly height: number },
  onLoaded: (atlas: HdAnimatedAtlas | null) => void,
): void {
  loadWechatCacheFirstImage(
    host,
    assetPath,
    cacheName,
    fallbackSize,
    (image, dimensions) =>
      onLoaded({
        image: image as unknown as CanvasImageSource,
        width: dimensions.width,
        height: dimensions.height,
        cellWidth: Math.round(dimensions.width / HD_ATLAS_COLUMNS),
        cellHeight: Math.round(dimensions.height / HD_ATLAS_ROWS),
      }),
    () => onLoaded(null),
  );
}

export const BATTLE_BG_PATH = 'assets/battle_bg.jpg';
export const BATTLE_BG_SIZE = { width: 768, height: 1376 } as const;

export interface BackgroundImageAsset {
  readonly image: CanvasImageSource;
  readonly width: number;
  readonly height: number;
}

/** Loads the battle background image directly; falls back to null on error. */
export function loadWechatBackgroundImage(
  host: WechatCharacterImageHost,
  onLoaded: (bg: BackgroundImageAsset | null) => void,
): void {
  let image: WechatCharacterImage;
  try {
    image = host.createImage();
  } catch {
    onLoaded(null);
    return;
  }
  let settled = false;
  const finish = (): boolean => {
    if (settled) return false;
    settled = true;
    pendingImages.delete(image);
    image.onload = null;
    image.onerror = null;
    return true;
  };
  pendingImages.add(image);
  image.onload = () => {
    if (!finish()) return;
    const dimensions = resolveLoadedCharacterDimensions(image, BATTLE_BG_SIZE);
    onLoaded({
      image: image as unknown as CanvasImageSource,
      width: dimensions.width,
      height: dimensions.height,
    });
  };
  image.onerror = () => {
    if (finish()) onLoaded(null);
  };
  try {
    image.src = BATTLE_BG_PATH;
  } catch {
    if (finish()) onLoaded(null);
  }
}

/** Loads both P1 and P2 5×6 HD animated sprite atlases for WeChat and compatible hosts. */
export function loadWechatDualHdAtlases(
  host: WechatCharacterImageHost,
  onAtlas: (player: PlayerId, atlas: HdAnimatedAtlas | null) => void,
): void {
  loadWechatHdAtlas(host, P1_HD_ATLAS_PATH, 'guiyuan-p1-hd.png', P1_HD_ATLAS_SIZE, (atlas) =>
    onAtlas('P1', atlas),
  );
  loadWechatHdAtlas(host, P2_HD_ATLAS_PATH, 'guiyuan-p2-hd.png', P2_HD_ATLAS_SIZE, (atlas) =>
    onAtlas('P2', atlas),
  );
}
