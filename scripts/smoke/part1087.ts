// smoke パート1087（SD24-009 知将プトレマイオス：オープンしたカードの破棄はデッキの破棄ではない＝公式 Q256。2026-11-29 ユーザー確認）
import { scenario } from "./scenario"
import { ans, B1, B2, B3, B4, NOISE, nm, top, verify, yes } from "./sd24blue"

const U009 = "SD24-009"
const GUARD = "BS18-002" // 守獣シシンガ（赤・コスト2）「お互いのデッキは破棄されない」Lv1〜3

console.log("=== 前提: カードの機械確認 ===")
{
    verify(U009, "知将プトレマイオス", "ultimate", 6, "blue")
    verify(GUARD, "守獣シシンガ", "spirit", 2, "red")
    verify(B1, "槍兵のジェフリー", "spirit", 1, "blue")
}

const me = { spirits: [{ card: B1 }], hand: [U009] }
const ign = new RegExp(`${NOISE.source}|^自分\\.知将プトレマイオス\\.(疲労|コア|Lv|BP)$`)
const steps = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0]): void => {
    t.act("me", { type: "summon", handIndex: 0 })
    ans(t, yes)
    ans(t, { type: "resolveChoice", cardIndex: 1 }) // 破棄する1枚（2枚目＝B3）
    ans(t, { type: "resolveChoice", order: [...t.state.pendingChoice!.orderPick!.keys] }) // 戻す順は今のまま、order で1回に全部返す（#1784）
}
const expect = [
    "自分.手札: 知将プトレマイオス → なし",
    "自分.知将プトレマイオス.場所: なし → アルティメット",
    "相手.デッキ枚数: 40 → 39",
    `相手.トラッシュ: なし → ${nm(B3)}`,
]

console.log("=== 009-2 動く：相手に「デッキは破棄されない」効果があっても、オープンした中の1枚は破棄される（Q256） ===")
scenario({
    name: "sd24-009-reveal-vs-guard",
    start: { interactive: true, me, opp: { spirits: [{ card: GUARD }], deck: top(B2, B3, B4) } },
    steps,
    expect,
    ignore: ign,
})

console.log("=== 009-2 比較：その効果が無い盤面でも同じく破棄される ===")
scenario({
    name: "sd24-009-reveal-no-guard",
    start: { interactive: true, me, opp: { deck: top(B2, B3, B4) } },
    steps,
    expect,
    ignore: ign,
})

// 007-3 多色アルティメット（シンボル2つが各色として数えられる）：data/cards に多色のアルティメットが無い（ultimate 4枚はすべて SD24 の青単色）ので書けない

console.log("すべてのチェックに合格しました 🎉（part1087）")
