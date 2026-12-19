// 原创像素精灵库（索引色矩阵 → 离屏画布缓存，零外部素材）
// 所有像素画为 100% 原创设计，轮廓色 #121024，FC 晚期高饱和国风配色

import type { OffscreenSurface, Platform } from '../platform/platform.ts';
import type { Dir } from '../core/types.ts';
import type { MapTheme } from '../core/world.ts';

type Grid = string[];
type Palette = Record<string, string>;

const BASE_PAL: Palette = {
  k: '#121024', // 深靛轮廓
  w: '#fff7e8', // 象牙白/高光
  s: '#f4c6a0', // 肤色
  S: '#d49a74', // 肤色阴影
  r: '#e03c2f', // 朱红
  R: '#9c1f1a', // 暗红
  g: '#f5c542', // 鎏金
  G: '#b88218', // 暗金
  b: '#2d75c8', // 海蓝
  B: '#184688', // 深蓝
  c: '#6fe4ff', // 碧青高光
  C: '#2ea2bd', // 青碧
  e: '#42b85f', // 翠绿
  E: '#1f7036', // 深绿
  p: '#8c5a32', // 木褐
  P: '#543218', // 深褐
  a: '#9aa8b8', // 银灰
  A: '#556070', // 暗铁灰
  d: '#283148', // 玄灰
  y: '#ffe794', // 浅金
  m: '#d96690', // 桃粉
  t: '#1b3556', // 海渊
  l: '#7ef2b8', // 碧玉
  L: '#2a8f7a', // 暗玉
  o: '#ff8a33', // 烈焰橙
  v: '#6d4c9e', // 紫电
};

// ---------------- 16×16 地图地砖 ----------------

const TILE_STONE: Grid = [
  'aaaaaaaaaAaaaaaa',
  'awwwwwwwAawwwwww',
  'aawaaaaAAaawaaaa',
  'aaaaaaaAAaaaaaaa',
  'aAAaaaaaAaAAaaaa',
  'AAAAAAAaAAAAAAAA',
  'aaaAwwwwwwwAaaaa',
  'aaaawaaaaaaAaaaa',
  'aaaaaaaAaaaaaaaa',
  'AAAAAAAaaAAAAAAA',
  'awwwwwwwAaaaaaaa',
  'aawaaaaAAawwwwww',
  'aaaaaaaAAaawaaaa',
  'aaaAAaaaaaaaAaaa',
  'AAAAAAAAAAAAAAAA',
  'aaaaaaaAaaaaaaaa',
];

const TILE_GRASS: Grid = [
  'eeeeeeeeEeeeeeee',
  'eEeeeeeleeEeeeee',
  'eeeEeeeeeeeeelee',
  'eeeeeEeeeeeeeeEe',
  'eleeEeeeeEeeeeee',
  'eeeeeeeeeeEeeeee',
  'eeeeEeeeeeeeEeee',
  'eeEeeeleeEeeeeee',
  'eeeeeeeeeeeeelee',
  'eEeeeeEeeeeeeeee',
  'eeeeeeeEeeeeEeee',
  'eeEeeeeeeeeeeeee',
  'eeeeeleeEeeeeEee',
  'eEeeeeeeeeEeeeee',
  'eeeeEeeeeeeeEeee',
  'eeeeeeeeEeeeeeee',
];

const TILE_WATER_0: Grid = [
  'bbbbbbbbBbbbbbbb',
  'bbbcwccbbbbbbbbb',
  'bbbbbBbbbbbBbbbb',
  'bbbbbbbbbbcwccbb',
  'bBbbbbbbbbbbbbbb',
  'bbbbBbbbbbbbbBbb',
  'bbbbbbcwccbbbbbb',
  'bbBbbbbbbbbbbbbb',
  'bbbbbbbbbBbbbcwb',
  'bbccwccbbbbbbbbb',
  'bbbbBbbbbBbbbbbb',
  'bbbbbbbbbbbbcwcb',
  'bBbbbbbBbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbcwccbbbbBbb',
  'bbbbbbbbbbbBbbbb',
];

const TILE_WATER_1: Grid = [
  'bbbbBbbbbbbbbbbb',
  'bbbbbbbcwccbbbbb',
  'bBbbbbbbbbbbBbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbcwccbbbbBbbbb',
  'bbbbbbbbbbcwccbb',
  'bbBbbbbBbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbBbbcwccbbbb',
  'bbbbbbbbbbbbBbbb',
  'bcwccbbBbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbBbbbcwccbbBb',
  'bbBbbbbbbbbbbbbb',
  'bbbbbbbbBbbbcwcb',
  'bbbbbcwccbbbbbbb',
];

const TILE_TREE_WALL: Grid = [
  'kkkkkkEEEEkkkkkk',
  'kkkkEEeeeeEEkkkk',
  'kkkEeeleeeeEEkkk',
  'kkEEeeeeleeeEEkk',
  'kkEeeeEEeeeeeEkk',
  'kEEeleeeeEEeeEEk',
  'kEEeeeeEeeeeeEEk',
  'kkEEeEEeeeEEeEkk',
  'kkkEEeeeeeEEEkkk',
  'kkkEEeEEeEEeEkkk',
  'kkkkkkpPppkkkkkk',
  'kkkkkkpPppkkkkkk',
  'kkkEEEpPppEEEkkk',
  'kkEEeePppPeeEEkk',
  'kkEEEEEEEEEEEEkk',
  'kkkkkkEEEEkkkkkk',
];

const TILE_ROOF: Grid = [
  'gGGGGGGGGGGGGGGg',
  'RRRRRRRRRRRRRRRR',
  'rkrkrkrkrkrkrkrk',
  'rRrRrRrRrRrRrRrR',
  'rrrrrrrrrrrrrrrr',
  'rkrkrkrkrkrkrkrk',
  'rRrRrRrRrRrRrRrR',
  'rrrrrrrrrrrrrrrr',
  'RRRRRRRRRRRRRRRR',
  'gGGGGGGGGGGGGGGg',
  'pppPpppPpppPpppP',
  'pkkpkkkpkkkpkkkp',
  'pwwpwwkpwwkpwwkp',
  'pggpwwkpwwkpggkp',
  'pppppppppppppppp',
  'PPPPPPPPPPPPPPPP',
];

const TILE_BRIDGE: Grid = [
  'GggggggggggggggG',
  'pPppppppppppppPp',
  'kppppppppppppppk',
  'pPppppppppppppPp',
  'kppppppppppppppk',
  'pPppppppppppppPp',
  'kppppppppppppppk',
  'pPppppppppppppPp',
  'kppppppppppppppk',
  'pPppppppppppppPp',
  'kppppppppppppppk',
  'pPppppppppppppPp',
  'kppppppppppppppk',
  'pPppppppppppppPp',
  'GggggggggggggggG',
  'PPPPPPPPPPPPPPPP',
];

const TILE_PALACE_FLOOR: Grid = [
  'LLLLLLLLLLLLLLLL',
  'LlllllllLllllllL',
  'LlCCCCClLlCCCClL',
  'LlCwwwClLlCwwClL',
  'LlCClCClLlCClClL',
  'LlCCCCClLlCCCClL',
  'LlllllllLllllllL',
  'LLLLLLLLLLLLLLLL',
  'LllllllLlllllllL',
  'LlCCCClLlCCCCClL',
  'LlCwwClLlCwwwClL',
  'LlCClClLlCClCClL',
  'LlCCCClLlCCCCClL',
  'LllllllLlllllllL',
  'LllllllLlllllllL',
  'LLLLLLLLLLLLLLLL',
];

const TILE_PALACE_WALL: Grid = [
  'kBBBBBBBBBBBBBBk',
  'BccccccccccccccB',
  'BCmCmCmCmCmCmCmB',
  'BCmmmmmmmmmmmmCB',
  'BCCmCmCmCmCmCmCB',
  'BCCCCCCCCCCCCCCB',
  'BBBBBBBBBBBBBBBB',
  'BttBttBttBttBttB',
  'BttBttBttBttBttB',
  'BttBttBttBttBttB',
  'BttBttBttBttBttB',
  'BttBttBttBttBttB',
  'BttBttBttBttBttB',
  'BBBBBBBBBBBBBBBB',
  'gGGGGGGGGGGGGGGg',
  'kkkkkkkkkkkkkkkk',
];

const TILE_PALACE_PILLAR: Grid = [
  'kggGGGGGGGGGGggk',
  'kGgyyyyyyyyyygGk',
  'kGGGGGGGGGGGGGGk',
  'kkkggrrgggrrggkk',
  'kkkggrrggrrgGkkk',
  'kkkgGygggyyGgkkk',
  'kkkggrrggrrgGkkk',
  'kkkggrrgggrrggkk',
  'kkkgGygggyyGgkkk',
  'kkkggrrggrrgGkkk',
  'kkkggrrgggrrggkk',
  'kkkgGygggyyGgkkk',
  'kkkggrrggrrgGkkk',
  'kGGGGGGGGGGGGGGk',
  'kGgyyyyyyyyyygGk',
  'kggGGGGGGGGGGggk',
];

const TILE_VORTEX_0: Grid = [
  'ttBbbbbccbbbbBtt',
  'tBbbbccwwccbbbBt',
  'BbbccbbbbbbccbbB',
  'bbccbbBBBBbbccbb',
  'bccbbBccccBbbccb',
  'bcbbBcwwwwcBbbcb',
  'bcbBcwttttwcBbcb',
  'bcbBcwttttwcBbcb',
  'bcbbBcwwwwcBbbcb',
  'bccbbBccccBbbccb',
  'bbccbbBBBBbbccbb',
  'BbbccbbbbbbccbbB',
  'tBbbbccwwccbbbBt',
  'ttBbbbbccbbbbBtt',
  'tttBBBBccBBBBttt',
  'tttttttttttttttt',
];

const TILE_VORTEX_1: Grid = [
  'tttBBBccccBBBttt',
  'tBBbbbcwwcbbbBBt',
  'BbbbcbbbbbbbcbbB',
  'bbcbBccccccBbcbb',
  'bcbBcBBttBBcBbcb',
  'bcBcwBccccBwcBcb',
  'bcBcwcttttcwcBcb',
  'bBBcwcttttcwcBBb',
  'bcBcwBccccBwcBcb',
  'bcbBcBBttBBcBbcb',
  'bbcbBccccccBbcbb',
  'BbbbcbbbbbbbcbbB',
  'tBBbbbcwwcbbbBBt',
  'tttBBBccccBBBttt',
  'ttBBBBBBBBBBBBtt',
  'tttttttttttttttt',
];

const TILE_GATE: Grid = [
  'gGGGGGGGGGGGGGGg',
  'krrrrgggggggrrrk',
  'krRRrGGGGGGGrRRk',
  'kggggggggggggggk',
  'kGGk........kGGk',
  'kGGk.gggggg.kGGk',
  'kGGk.gwwwwg.kGGk',
  'kGGk.gwccwg.kGGk',
  'kGGk.gwccwg.kGGk',
  'kGGk.gwwwwg.kGGk',
  'kGGk.gggggg.kGGk',
  'kGGk........kGGk',
  'kGGk........kGGk',
  'gGGg........gGGg',
  'GGGG,,,,,,,,GGGG',
  'kkkk,,,,,,,,kkkk',
];

const TILE_DOOR: Grid = [
  'kGGGGGGGGGGGGGGk',
  'kGgrrrrrrrrrrgGk',
  'kGgrggggggggrgGk',
  'kGgrgBBBBBBgrgGk',
  'kGgrgBccccBgrgGk',
  'kGgrgBcwwcBgrgGk',
  'kGgrgBcwwcBgrgGk',
  'kGgrgBccccBgrgGk',
  'kGgrgBccccBgrgGk',
  'kGgrgBBBBBBgrgGk',
  'kGgrggggggggrgGk',
  'kGgrrrrrrrrrrgGk',
  'kGggggggggggggGk',
  'kGGGGggggggGGGGk',
  'GGGG::::::::GGGG',
  'kkkk::::::::kkkk',
];

// ---------------- 16×16 物件与 NPC ----------------

const CHEST_CLOSED: Grid = [
  '................',
  '................',
  '..kkkkkkkkkkkk..',
  '.kppppppppppppk.',
  '.kpGGGGGGGGGGpk.',
  '.kpggggggggggpk.',
  '.kpPppppppppPpk.',
  '.kgggggwwgggggk.',
  '.kPPPPgkkPPPPPk.',
  '.kppppggggppppk.',
  '.kppppppppppppk.',
  '.kPPggggggggPPk.',
  '.kPPPPPPPPPPPPk.',
  '..kkkkkkkkkkkk..',
  '................',
  '................',
];

const CHEST_OPEN: Grid = [
  '..kkkkkkkkkkkk..',
  '.kPPPPPPPPPPPPk.',
  '.kPwwwwwwwwwwPk.',
  '.kPggGGGGGGggPk.',
  '.kkkkkkkkkkkkkk.',
  '.kPddddddddddPk.',
  '.kpddyyyyyyddpk.',
  '.kpddywwwwyddpk.',
  '.kPddyyyyyyddPk.',
  '.kppppggggppppk.',
  '.kppppppppppppk.',
  '.kPPggggggggPPk.',
  '.kPPPPPPPPPPPPk.',
  '..kkkkkkkkkkkk..',
  '................',
  '................',
];

const BOAT: Grid = [
  '........k.......',
  '.......kpk......',
  '......kpwwk.....',
  '.....kpwwwwk....',
  '....kpwwrwwk....',
  '....kpwwwwk.....',
  '.....kppppk.....',
  '.kkkkkppppkkkkk.',
  'kppppppppppppppk',
  'kppPPppppppPPppk',
  'kPPppppppppppPPk',
  '.kPPPPPPPPPPPPk.',
  '..kcccccccccck..',
  '...kkkkkkkkkk...',
  '................',
  '................',
];

// 哪吒（正面站立 / 迈步）
const NEZHA_DOWN_0: Grid = [
  '..kkk..kk..kkk..',
  '.kddk.krk.kddk..',
  '.kddkkrgkkdkdk..',
  '..kkssswssskk...',
  '...ksSkssSsk....',
  '...kskssssksk...',
  '...ksSssssSsk...',
  '..rRkkggggkkRr..',
  '.rRrkrwrrwrkrRr.',
  '.rr.krggggkr.rr.',
  '.r..kkRRRRkk..r.',
  '....keekkeek....',
  '....ksekkesk....',
  '....krrk.krrk...',
  '....kggk.kggk...',
  '....kkkk.kkkk...',
];

const NEZHA_DOWN_1: Grid = [
  '..kkk..kk..kkk..',
  '.kddk.krk.kddk..',
  '.kddkkrgkkdkdk..',
  '..kkssswssskk...',
  '...ksSkssSsk....',
  '...kskssssksk...',
  '...ksSssssSsk...',
  '..rRkkggggkkRr..',
  '.rr.krwrrwrkrRr.',
  '....krggggkr.rr.',
  '...kkgRRRRkk..r.',
  '...keek.keek....',
  '...ksek..ksek...',
  '..krrk...krrk...',
  '..kggk....kkk...',
  '..kkkk..........',
];

const NEZHA_UP_0: Grid = [
  '..kkk..kk..kkk..',
  '.kddk.krk.kddk..',
  '.kddkkddkkdddk..',
  '..kkdddddddkk...',
  '...kddddddddk...',
  '...krRRRRRRrk...',
  '..rRkkggggkkRr..',
  '.rRrkrRRRRrkrRr.',
  '.rr.krrrrrrk.rr.',
  '.r..krggggkr..r.',
  '....kkRRRRkk....',
  '....keekkeek....',
  '....ksskkssk....',
  '....krrk.krrk...',
  '....kggk.kggk...',
  '....kkkk.kkkk...',
];

const NEZHA_LEFT_0: Grid = [
  '...kkk.kk.......',
  '..kddkkrgk......',
  '..kddkdddsk.....',
  '..kkddssswk.....',
  '...kssskssk.....',
  '...kSsssssk.....',
  '...kssSsssk.....',
  '..rRkkggggkk....',
  '.rRrkrwrrwrkr...',
  '.rr.krggggkr....',
  '.r..kkRRRRkk....',
  '....keekkeek....',
  '....ksek.ksk....',
  '....krrk.krrk...',
  '....kggk.kggk...',
  '....kkkk.kkkk...',
];

// NPC 通用绘制模板
const NPC_ELDER: Grid = [
  '.....kkkkkk.....',
  '....kwwwwwwk....',
  '...kwwaaaawwk...',
  '...kssswssssk...',
  '...kskssssksk...',
  '...kswwwwwwsk...',
  '..kwwwwwwwwwwk..',
  '..keEEggggEEek..',
  '..keeeEEEEeeek..',
  '.kpkeeggggkek...',
  '.kpkeEEeeEEek...',
  '.kpkkeeEEeekk...',
  '.kpk.keeeeek....',
  '.kpk.kEeeEek....',
  '.kpk.kpppppk....',
  '..k..kkkkkkk....',
];

const NPC_INNKEEPER: Grid = [
  '.....kkkkkk.....',
  '....kddddddk....',
  '...kddggggddk...',
  '...kssswssssk...',
  '...kskssssksk...',
  '...ksSssssSsk...',
  '....kksssskk....',
  '...krrwwwwrrk...',
  '..krrRRRRRRrrk..',
  '..kskrgwwgrksk..',
  '..kkkrrRRrrkkk..',
  '...krrRRRRrrk...',
  '...kppkkkkppk...',
  '...kppk..kppk...',
  '...kddk..kddk...',
  '...kkkk..kkkk...',
];

const NPC_MERCHANT: Grid = [
  '.....kkkkkk.....',
  '....kBBBBBBk....',
  '...kbbggggbbk...',
  '...kssswssssk...',
  '...kskssssksk...',
  '...ksSssssSsk...',
  '....kksssskk....',
  '...kCCwwwwCCk...',
  '..kcccCCCCccck..',
  '..kskcggggcksk..',
  '..kkkccCCcckkk..',
  '...kccCCCCcck...',
  '...kppkkkkppk...',
  '...kppk..kppk...',
  '...kddk..kddk...',
  '...kkkk..kkkk...',
];

const NPC_BLACKSMITH: Grid = [
  '.....kkkkkk.....',
  '....krrrrrrk....',
  '...kdddddssdk...',
  '...ksSkssSssk...',
  '...kskssssksk...',
  '...kssssssssk...',
  '....kSSSSSSk....',
  '..kssAAAAAAssk..',
  '.kssAAPPPPAAsak.',
  '.ksk.kPPPPk.kAk.',
  '.kkk.kPPPPk..k..',
  '.....kPPPPk.....',
  '....kddkkddk....',
  '....kddk.kddk...',
  '....kppk.kppk...',
  '....kkkk.kkkk...',
];

const NPC_LONGNV: Grid = [
  '...kk.kkkk.kk...',
  '..kbbkBBBBkbbk..',
  '..kbbccwwccbbk..',
  '..kbbssswssbbk..',
  '..kbkskssksbkb..',
  '..kbksSssSsbkb..',
  '...kcklwwlkck...',
  '..kcckllllkcck..',
  '.kcckcllllckcck.',
  '.kck.kCCCCk.kck.',
  '..k..klCCLk..k..',
  '....kccLLcck....',
  '....kbbccbbk....',
  '....kBBccBBk....',
  '....kcckkcck....',
  '....kkkkkkkk....',
];

const NPC_VILLAGER: Grid = [
  '....kkkkkkkk....',
  '...kggggggggk...',
  '..kGGGGGGGGGGk..',
  '...kssswssssk...',
  '...kskssssksk...',
  '...ksSssssSsk...',
  '....kksssskk....',
  '...kppwwwwppk...',
  '..kppPPPPPPppk..',
  '..kskpEEEEpksk..',
  '..kkkppPPppkkk..',
  '...kppPPPPppk...',
  '...kddkkkkddk...',
  '...kddk..kddk...',
  '...kppk..kppk...',
  '...kkkk..kkkk...',
];

const NPC_AOBING: Grid = [
  '..kc..kkkk..ck..',
  '.kcwkBBBBBBkwck.',
  '..kBbbccccbbBk..',
  '...kssswssssk...',
  '...kskssssksk...',
  '...ksSssssSsk...',
  '..kaakbbbbkaak..',
  '.kaackbwwbkcaak.',
  '.kak.kbccbk.kak.',
  '.kck.kBBBBk.kck.',
  '..k..kaBBak..k..',
  '....kccbbcck....',
  '....kBBkkBBk....',
  '....kackkack....',
  '....kcck.kcck...',
  '....kkkk.kkkk...',
];

const NPC_LONGWANG: Grid = [
  '.kg.kkkkkkkk.gk.',
  'kgwkggggggggkwgk',
  '.kGgkggwwggkgGk.',
  '..kBBbbbbbbBBk..',
  '..kbkgkbbkgkbk..',
  '..kgkccwwcckgk..',
  '..kGGggggggGGk..',
  '.krRkggwwggkRrk.',
  '.kRrkgrgggrkrRk.',
  '.krRkggGGggkRrk.',
  '..kggkRRRRkggk..',
  '...kggGGGGggk...',
  '...kRRkkkkRRk...',
  '...kggk..kggk...',
  '...kRRk..kRRk...',
  '...kkkk..kkkk...',
];

// ---------------- 16×16 肖像（放大绘制 32×32 或 28×28） ----------------
const PORTRAITS: Record<string, Grid> = {
  nezha: [
    '..kkk..rr..kkk..',
    '.kddk.krgk.kddk.',
    '.kddkkddddkkddk.',
    '..kkssswsssskk..',
    '..kssssssssssk..',
    '..kskwksskwksk..',
    '..kskdksskaksk..',
    '..kssSssssSssk..',
    '..kssskrrksssk..',
    '...kssssssssk...',
    '..rrkkggggkkrr..',
    '.rRrkrwrrwrkrRr.',
    '.rrrkrggggkrrrr.',
    '..rrkkRRRRkkrr..',
    '...kkeeEEeekk...',
    '....kkkkkkkk....',
  ],
  longnv: [
    '..kk.kbbbbk.kk..',
    '.kcckbccccbkcck.',
    '.kbbkbBBBBbkbbk.',
    '.kbbkssswsskbbk.',
    '.kbbssssssssbbk.',
    '.kbbskwsswkssbk.',
    '.kbbskdsskdssbk.',
    '.kbbsSssssSssbk.',
    '.kbbsssmmsssbkk.',
    '..kbbssssssbbk..',
    '..kcckllllkcck..',
    '.kccklwccwlckck.',
    '.kcckcllllckcck.',
    '..kckkCCCCkkck..',
    '...kkBBBBBBkk...',
    '....kkkkkkkk....',
  ],
  elder: [
    '....kkkkkkkk....',
    '...kwwwwwwwwk...',
    '..kwwaaaaaawwk..',
    '..kassswssssak..',
    '..kasSssssSsak..',
    '..kaskksskkask..',
    '..kassssssssak..',
    '..kawwwwwwwwak..',
    '..kwwwwwwwwwwk..',
    '...kwwwwwwwwk...',
    '..keEEwwwwEEek..',
    '.keeeEggggEeeek.',
    '.keeeeEEEEeeeek.',
    '..keeeeEEeeeek..',
    '...kkEEEEEekk...',
    '....kkkkkkkk....',
  ],
  innkeeper: NPC_INNKEEPER,
  merchant: NPC_MERCHANT,
  blacksmith: NPC_BLACKSMITH,
  villager: NPC_VILLAGER,
  aobing: [
    '.kc...kkkk...ck.',
    '.kcwkBBggBBkwck.',
    '..kBbbccccbbBk..',
    '..kBssswssssBk..',
    '..kssssssssssk..',
    '..kskcksskcsk...',
    '..kssSssssSssk..',
    '..kssskddksssk..',
    '...kssssssssk...',
    '..kaakbbbbkaak..',
    '.kaackbwwbkcaak.',
    '.kaccbbbbbbccak.',
    '..kccBBBBBBcck..',
    '...kkBBaaBBkk...',
    '....kcckkcck....',
    '....kkkkkkkk....',
  ],
  longwang: [
    '.kg.kggkkggk.gk.',
    'kgwkggwggwggkwgk',
    '.kGGggggggggGGk.',
    '..kBBBBBBBBBBk..',
    '.kBbbccccccbbBk.',
    '.kBbgkwkkwkgbBk.',
    '.kBbccccccccbBk.',
    '.kgBBgwwwwgBBgk.',
    'kggBkrrgggrkBggk',
    '.kgkggwwwwggkgk.',
    '..kggGGGGGGggk..',
    '.krRkggggggkRrk.',
    '.kRrkggwwggkrRk.',
    '.krRkkGGGGkkRrk.',
    '..kkkRRRRRRkkk..',
    '....kkkkkkkk....',
  ],
};

// ---------------- 8×8 小图标 ----------------
const ICONS: Record<string, Grid> = {
  weapon: [
    '......ww',
    '.....wrw',
    '....wrwk',
    '...gwwk.',
    '..gpgk..',
    '.kppk...',
    'kppk....',
    '.kk.....',
  ],
  armor: [
    '.kk..kk.',
    'krRkkRrk',
    'krrggrrk',
    'krrrrrrk',
    '.krggrk.',
    '.krrrrk.',
    '.krRRrk.',
    '..kkkk..',
  ],
  shoes: [
    '..kkk...',
    '.koggk..',
    '.koook..',
    'kggwggk.',
    'korrrok.',
    'kggwggk.',
    'koooook.',
    '.kkkkk..',
  ],
  potion: [
    '..kkkk..',
    '..kppk..',
    '..kwwk..',
    '.keEEEk.',
    'keeeeee.',
    'keweeeek',
    'kEEEEEEk',
    '.kkkkkk.',
  ],
  treasure: [
    '..kkkk..',
    '.kcwwck.',
    'kccwwcck',
    'kcwccwck',
    'kcccccck',
    'kCCccCCk',
    '.kCCCCk.',
    '..kkkk..',
  ],
  gold: [
    '..kkkk..',
    '.kgyygk.',
    'kgywwygk',
    'kgykkygk',
    'kgyggygk',
    'kGGggGGk',
    '.kGGGGk.',
    '..kkkk..',
  ],
};

// ---------------- 战斗立绘（16×16/20×20/24×24 原创像素矩阵） ----------------

const ENEMY_HAIZU: Grid = [
  '.....kk..kk.....',
  '....kEekkeEk....',
  '....keEEEEek....',
  '...keEwkkwEek...',
  '...keeeeeeeeek..',
  '..kEekwwwwkeEk..',
  '..kEEkkkkkkEEk..',
  '.kppkeeeeeekakk.',
  '.kpk.keEEek.kak.',
  '.kpk.kggggk.kAk.',
  '..k..kppPPk..k..',
  '....keekkeek....',
  '....kEek.kEek...',
  '...kEEek.kEEek..',
  '...kpppk.kpppk..',
  '...kkkk...kkkk..',
];

const ENEMY_XIEJIANG: Grid = [
  '.kk..........kk.',
  'krrk..kkkk..krrk',
  'kRrrkkrrrrkkrrRk',
  '.kRrkrrwwrrkrRk.',
  '..kkkrkrrkrkkk..',
  '..krrrrrrrrrrk..',
  '.krrRRggggRRrrk.',
  'krrkRRRRRRRRkrrk',
  'krk.krrwwrrk.krk',
  '.k..kRRRRRRk..k.',
  '..krrkrrrrkrrk..',
  '.kRrk.kRRk.krRk.',
  '.krk..krrk..krk.',
  '.kk...kRRk...kk.',
  '......kkkk......',
  '................',
];

const ENEMY_YECHA: Grid = [
  '..kk..kkkk..kk..',
  '.krRkBBBBBBkRrk.',
  '..kBbbccccbbBk..',
  '..kBbwkcckwbBk..',
  '..kBbbbbbbbbBk..',
  '..kBbkwwwwkbBk..',
  '.kggkBBBBBBkaak.',
  'kgwk.kBggBk.kwwk',
  '.kgk.krRRrk.kak.',
  '.kpk.kBBBBk.kAk.',
  '.kpk.kbBBbk.kAk.',
  '..k.kbbkkbbk.k..',
  '....kBBk.kBBk...',
  '...kccck.kccck..',
  '...kBBBk.kBBBk..',
  '...kkkk...kkkk..',
];

const ENEMY_GUIBING: Grid = [
  '.....kkkkkk.....',
  '....kEEEEeek....',
  '...kEEwkkwEEk...',
  '..keeeeeeeeeek..',
  '.kGGggggggggGGk.',
  'kGggGGGGGGGGggGk',
  'kgGgeeeeeeeegGgk',
  'kGgggeEEEEegggGk',
  'kGGggeeEEeeggGGk',
  '.kGGggggggggGGk.',
  '.kEekGGGGGGkeEk.',
  '.kEEk.kEEk.kEEk.',
  '..kk..kEEk..kk..',
  '..keeek..keeek..',
  '..kEEEk..kEEEk..',
  '..kkkkk..kkkkk..',
];

const ENEMY_AOBING: Grid = [
  '..kcc...kkkk...cck..',
  '.kccwkBBBBBBBBkwcck.',
  '..kBBbbccccccbbBBk..',
  '...kBBssswssssBBk...',
  '...kBssksssskssBk...',
  '..kBksSssssssSskBk..',
  '..kckkbbbbbbbbkkck..',
  '.kaackbwwccwwbkcaak.',
  '.kacckbbccccbbkccak.',
  'kwwackBBggggBBkcawk.',
  '.kack.kBBBBBBk.kcak.',
  '.kack.kccBBcck.kcak.',
  '.kak..kBBggBBk..kak.',
  '..k..kcck..kcck..k..',
  '....kBBck..kcBBk....',
  '....kaack..kcaak....',
  '...kccck....kccck...',
  '...kBBBk....kBBBk...',
  '...kkkkk....kkkkk...',
  '....................',
];

const ENEMY_LONGWANG: Grid = [
  '..kg..kkkk..kkkk..kg..',
  '.kgwkkggggkkggggkkwgk.',
  'kggwkggwwwwwwggwwkwggk',
  '.kGGgBBBBBBBBBBBBgGGk.',
  '..kBbbbccccccccbbbBk..',
  '.kBBbgkccwwwwcckgbBBk.',
  'kgBBbckkwkkkkwkkcbBBgk',
  '.kGbbccwccbbccwccbbGk.',
  'kggGBbbggggggggbbBGggk',
  '.kGgkrRkggwwggkRrkGGk.',
  'krrkkRRkrggggkrRRkkrrk',
  'kRrrkggkrrRRrrkggkrrRk',
  '.kRrkGGkggggggkGGkrRk.',
  '..kkkgGkRRRRRRkGgkkk..',
  '.kcckgGGkggggkGGgkcck.',
  '.kBBkgggkRRRRkgggkBBk.',
  '.kBckGggkggggkggGkcBk.',
  '..kk.kggkRRRRkggk.kk..',
  '.....kGGggggggGGk.....',
  '....kRRkggggggkRRk....',
  '....kggk..kk..kggk....',
  '....kkkk..kk..kkkk....',
];

function flipX(grid: Grid): Grid {
  return grid.map((row) => row.split('').reverse().join(''));
}

export class SpriteAtlas {
  private cache = new Map<string, OffscreenSurface>();
  private platform: Platform;

  constructor(platform: Platform) {
    this.platform = platform;
  }

  private bake(key: string, grid: Grid, palette: Palette = BASE_PAL, bg?: string): CanvasImageSource {
    const existing = this.cache.get(key);
    if (existing) return existing.canvas;
    const h = grid.length;
    const w = grid[0].length;
    const surf = this.platform.createOffscreenCanvas(w, h);
    const { ctx } = surf;
    if (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
    }
    for (let y = 0; y < h; y++) {
      const row = grid[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') continue;
        const col = palette[ch];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    this.cache.set(key, surf);
    return surf.canvas;
  }

  tile(theme: MapTheme, ch: string, animFrame: number): CanvasImageSource {
    const f = animFrame & 1;
    if (theme === 'town') {
      if (ch === '#') return this.bake('t_tree', TILE_TREE_WALL, BASE_PAL, '#2d7a42');
      if (ch === '=') return this.bake('t_roof', TILE_ROOF, BASE_PAL, '#543218');
      if (ch === '.') return this.bake('t_grass', TILE_GRASS, { ...BASE_PAL, e: '#3f9c54', E: '#2f8243', l: '#56b568' });
      if (ch === ':') return this.bake('t_bridge', TILE_BRIDGE);
      return this.bake('t_stone', TILE_STONE, { ...BASE_PAL, a: '#a2aeb0', A: '#7f8c91', w: '#b8c3c4' });
    }
    if (theme === 'palace') {
      if (ch === '#') return this.bake('p_wall', TILE_PALACE_WALL);
      if (ch === '=') return this.bake('p_pillar', TILE_PALACE_PILLAR, BASE_PAL, '#2a8f7a');
      if (ch === '~') return this.bake(f ? 't_water1' : 't_water0', f ? TILE_WATER_1 : TILE_WATER_0, { ...BASE_PAL, b: '#13315c', B: '#0a1d3d', c: '#2d75c8', w: '#6fe4ff' });
      if (ch === ':') return this.bake('t_bridge_p', TILE_BRIDGE, { ...BASE_PAL, p: '#5bc2dc', P: '#247299', g: '#c8f8ff', G: '#4a98ba' });
      return this.bake('p_floor', TILE_PALACE_FLOOR, { ...BASE_PAL, l: '#4ea899', L: '#2c7872', C: '#388f8a', w: '#86d6c8' });
    }
    // coast
    if (ch === '#') return this.bake('t_tree', TILE_TREE_WALL, BASE_PAL, '#2d7a42');
    if (ch === '~') return this.bake(f ? 't_water1' : 't_water0', f ? TILE_WATER_1 : TILE_WATER_0);
    if (ch === ',') return this.bake('t_sand', TILE_STONE, { ...BASE_PAL, a: '#d6be86', A: '#b49a5d', w: '#e5d19d' });
    if (ch === ':') return this.bake('t_bridge', TILE_BRIDGE);
    return this.bake('t_grass', TILE_GRASS, { ...BASE_PAL, e: '#3f9c54', E: '#2f8243', l: '#56b568' });
  }

  warpTile(style: 'gate' | 'vortex' | 'door' | undefined, animFrame: number): CanvasImageSource {
    if (style === 'vortex') return this.bake(animFrame & 1 ? 'vortex1' : 'vortex0', animFrame & 1 ? TILE_VORTEX_1 : TILE_VORTEX_0);
    if (style === 'door') return this.bake('door', TILE_DOOR);
    return this.bake('gate', TILE_GATE);
  }

  player(dir: Dir, step: number): CanvasImageSource {
    const f = step & 1;
    if (dir === 'up') return this.bake(f ? 'p_up1' : 'p_up0', f ? flipX(NEZHA_UP_0) : NEZHA_UP_0);
    if (dir === 'left') return this.bake(f ? 'p_l1' : 'p_l0', NEZHA_LEFT_0);
    if (dir === 'right') return this.bake(f ? 'p_r1' : 'p_r0', flipX(NEZHA_LEFT_0));
    return this.bake(f ? 'p_d1' : 'p_d0', f ? NEZHA_DOWN_1 : NEZHA_DOWN_0);
  }

  npc(name: string): CanvasImageSource {
    switch (name) {
      case 'elder': return this.bake('npc_elder', NPC_ELDER);
      case 'innkeeper': return this.bake('npc_inn', NPC_INNKEEPER);
      case 'merchant': return this.bake('npc_merchant', NPC_MERCHANT);
      case 'blacksmith': return this.bake('npc_smith', NPC_BLACKSMITH);
      case 'longnv': return this.bake('npc_longnv', NPC_LONGNV);
      case 'aobing': return this.bake('npc_aobing', NPC_AOBING);
      case 'longwang': return this.bake('npc_longwang', NPC_LONGWANG);
      default: return this.bake('npc_villager', NPC_VILLAGER);
    }
  }

  chest(open: boolean): CanvasImageSource {
    return this.bake(open ? 'chest_open' : 'chest_closed', open ? CHEST_OPEN : CHEST_CLOSED);
  }

  boat(): CanvasImageSource {
    return this.bake('boat', BOAT);
  }

  portrait(name: string): CanvasImageSource | null {
    const g = PORTRAITS[name];
    if (!g) return null;
    return this.bake(`port_${name}`, g);
  }

  icon(name: 'weapon' | 'armor' | 'shoes' | 'potion' | 'treasure' | 'gold'): CanvasImageSource {
    return this.bake(`ico_${name}`, ICONS[name]);
  }

  enemy(defId: string): CanvasImageSource {
    switch (defId) {
      case 'xiejiang': return this.bake('e_xiejiang', ENEMY_XIEJIANG);
      case 'yecha': return this.bake('e_yecha', ENEMY_YECHA);
      case 'guibing': return this.bake('e_guibing', ENEMY_GUIBING);
      case 'aobing': return this.bake('e_aobing', ENEMY_AOBING);
      case 'donghai_longwang': return this.bake('e_longwang', ENEMY_LONGWANG);
      default: return this.bake('e_haizu', ENEMY_HAIZU);
    }
  }
}
