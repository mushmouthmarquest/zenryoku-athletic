// 受賞メダル。id は保存に使うので変えないこと
import { settings } from './settings.js';

// tier：bronze（銅）/ silver（銀）/ gold（金）
// score を持つものは「1 回の走りのスコア」で取れる
export const MEDALS = [
  { id: 'd1000', icon: '👟', tier: 'bronze', name: 'はじめの 1 キロ！', hint: '1 回で 1000 点走る', score: 1000 },
  { id: 'd5000', icon: '🏃', tier: 'bronze', name: '5 キロ走った！', hint: '1 回で 5000 点走る', score: 5000 },
  { id: 'd10000', icon: '🎉', tier: 'silver', name: 'おめでとう！10000 メートル！', hint: '1 回で 10000 点走る', score: 10000 },
  { id: 'dhalf', icon: '🏅', tier: 'silver', name: 'ハーフマラソン！', hint: `1 回で ${Math.round(settings.fullMarathon / 2)} 点走る`, score: Math.round(settings.fullMarathon / 2) },
  { id: 'dfull', icon: '🏆', tier: 'gold', name: 'フルマラソン！', hint: `1 回で ${settings.fullMarathon} 点走る`, score: settings.fullMarathon },
  { id: 'd100000', icon: '🌏', tier: 'gold', name: 'ウルトラマラソン！100 キロ！', hint: '1 回で 100000 点走る', score: 100000 },
  { id: 'stars100', icon: '⭐', tier: 'bronze', name: '星コレクター', hint: '星を合計 100 個集める' },
  { id: 'run30', icon: '🌟', tier: 'silver', name: '星の嵐', hint: '1 回の走りで星を 30 個取る' },
  { id: 'rocket', icon: '🚀', tier: 'bronze', name: '初めて空を飛んだ！', hint: 'ロケットを使う' },
  { id: 'shield', icon: '🛡️', tier: 'bronze', name: 'バリアに助けられた！', hint: 'バリアでぶつかっても助かる' },
  { id: 'tramp', icon: '🤸', tier: 'bronze', name: '大ジャンプ！', hint: 'トランポリンで跳ぶ' },
  { id: 'sea', icon: '🌊', tier: 'bronze', name: 'はじめての海', hint: '走っていると来る海に入る' },
  { id: 'treasure', icon: '🎁', tier: 'silver', name: '宝さがし', hint: '海の底の宝箱を開ける' },
  { id: 'sea3', icon: '🐬', tier: 'gold', name: '海の名人', hint: '1 回の走りで、海を 3 回泳ぎきる' },
  { id: 'forest', icon: '🌲', tier: 'bronze', name: 'はじめての森', hint: '走っていると来る森に入る' },
  { id: 'lion10', icon: '🦁', tier: 'silver', name: 'ライオンより速く', hint: '1 回の走りで、ライオンを 10 頭よける' },
  { id: 'jump1000', icon: '🦘', tier: 'silver', name: 'ジャンプ 1000 回', hint: 'ジャンプを合計 1000 回する' },
  { id: 'slide30', icon: '🛝', tier: 'bronze', name: 'スライディング名人', hint: '1 回の走りで、スライディングを 30 回する' },
  { id: 'plank10', icon: '🪵', tier: 'silver', name: '足場マスター', hint: '1 回の走りで、浮いている足場に 10 回乗る' },
  { id: 'stars1000', icon: '💫', tier: 'gold', name: '星の大金持ち', hint: '星を合計 1000 個集める' },
  { id: 'items10', icon: '🎒', tier: 'bronze', name: 'アイテム好き', hint: 'アイテムを合計 10 回使う' },
  { id: 'play50', icon: '🔁', tier: 'silver', name: '50 回チャレンジ', hint: '合計 50 回遊ぶ' },
  { id: 'oops', icon: '🐣', tier: 'bronze', name: 'あわてんぼう', hint: '100 点より前にぶつかる' },
  { id: 'night', icon: '🌙', tier: 'silver', name: '夜のランナー', hint: '一番速くなるまで走る' },
  { id: 'dress', icon: '👕', tier: 'bronze', name: '初めての着替え', hint: 'お店でスキンに着替える' },
  { id: 'allskins', icon: '👑', tier: 'gold', name: '衣装コンプリート', hint: 'スキンを全部集める' },
];
