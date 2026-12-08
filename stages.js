// =============================================================
//  ステージの一覧
//  新しいステージを足す時は、ここに 1 つ足して、
//  main.js の makeStageObstacle と背景の描き方を足す。
// =============================================================

export const STAGES = {
  // いつものアスレチック（朝 → 夕方 → 夜）
  normal: {
    name: 'アスレチック',
    sea: true,       // 海の区間が来るか
    forest: true,    // 森の区間が来るか
    gadgets: true,   // パソコン・テレビ・レンジが落ちているか
    ranking: true,   // ランキング（トップ 10）に入るか
    // 色：[朝, 夕方, 夜]。速くなるにつれて、朝 → 夕方 → 夜 に変わる
    pal: {
      skyTop: ['#2a86e8', '#3a2a78', '#050a24'],
      skyMid: ['#8fd3ff', '#ff7a59', '#16204d'],
      skyLow: ['#fff0b0', '#ffc88a', '#2e3672'],
      far: ['#8cc3d6', '#9a5c8f', '#1d2350'],
      mid: ['#5aa890', '#6b3f73', '#151a3d'],
      trees: ['#2f7a50', '#3d2450', '#0d1130'],
      grass: ['#7ee05a', '#6cc24a', '#2f6b45'],
      grassDark: ['#58c03e', '#4c9a35', '#214d33'],
      dirt: ['#a8743f', '#8a5a3b', '#3b2b2e'],
      dirtDark: ['#86582e', '#6e432a', '#2a1f24'],
    },
  },

  // チュートリアル（ホームの「📖 チュートリアル」から。見た目は現世と同じ・記録には入れない）
  tutorial: {
    name: 'チュートリアル',
    sea: false,
    forest: false,
    gadgets: false,
    ranking: false,
    pal: null,       // 下で現世と同じ色にする
  },

  // 魔界（赤黒い空・溶岩・骨やドクロの障害物）
  makai: {
    name: '魔界',
    sea: false,
    forest: false,
    gadgets: false,
    ranking: false,  // 魔界のハイスコアは別に記録する
    pal: {
      skyTop: ['#2a0610', '#0a0208'],
      skyMid: ['#7a1020', '#2a0614'],
      skyLow: ['#d0401a', '#5a1010'],
      far: ['#3a0a1a', '#1a0410'],
      mid: ['#24060f', '#12020a'],
      trees: ['#14030a', '#080105'],
      grass: ['#2a2024', '#1a1216'],      // 地面の上の黒い岩
      grassDark: ['#ff5a1a', '#d03a10'],  // 岩の割れ目の溶岩
      dirt: ['#3a2a2c', '#1e1418'],
      dirtDark: ['#241a1c', '#120c0e'],
    },
  },
};
STAGES.tutorial.pal = STAGES.normal.pal;
