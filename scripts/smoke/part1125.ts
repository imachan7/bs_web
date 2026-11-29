// smoke パート1125（SD27 赤 001・002・003：処理順の表 SD27_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { getCard } from "./helpers"
import {
    C001, C002, C003, DINO, FLAME, N001, N002, N003, OPP_U, QSAND, R4, U005, UX02, VAN,
    ans, castAfterBlock, drive, foe, foeName, gone, light, lightBrave, nm, pick, pickOneCard, pickOption, plain, scenario, skip, summoned, verify, verifyParts, verifySD27, yes,
} from "./sd27red"
import type { ScenarioCtx } from "./sd27red"
import { assert } from "./helpers"

const SELF_DESTROY = "BS02-099" // ライフチェイン（緑マジック・コスト5・フラッシュ：自分のスピリット1体を破壊）

console.log("=== 前提: カードの機械確認 ===")
verifySD27()
verifyParts()
verify(SELF_DESTROY, "ライフチェイン", "magic", 5, "green")

const NU = getCard(U005).name
const sm = (name: string, extra = ""): RegExp => new RegExp(`${summoned(name, extra).source}|トラッシュのコア|^相手\\.`)

// ---- 001-1 【スピリットソウル：赤】アルティメットを召喚するとき赤シンボル1つを追加 ----
// 005（コスト3・軽減赤赤・召喚条件：コスト1以上のスピリット）。場の赤シンボルがピクシス1つだけなら、追加の1つと合わせて軽減2（コスト1）＋Lv3 の1コア＝リザーブ2
console.log("=== 001-1 動く：ピクシス1体（赤シンボル1つ＋追加1つ）でコスト1で召喚できる（リザーブ2） ===")
scenario({
    name: "sd27-001-1-ok",
    start: { me: { spirits: [{ card: C001 }], hand: [U005], reserve: 2 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [`自分.手札: ${NU} → なし`, `自分.${NU}.場所: なし → アルティメット`],
    ignore: sm(NU),
})
console.log("=== 001-1 動かない：追加のシンボルが無ければ（リザーブ2では）召喚できない＝ピクシスがいなければ ===")
scenario({
    name: "sd27-001-1-nopixis",
    start: { me: { spirits: [{ card: VAN }], hand: [U005], reserve: 2 } },
    steps(t) {
        // 赤シンボルは ロクケラトプス の1つだけ → 軽減1・コスト2＋1コアでリザーブ3が要る
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
// X02（コスト9・軽減 赤4・U2・召喚条件：赤スピリット/アルティメット）。ピクシス2体なら追加も2つ：赤4つで軽減4＝コスト5＋1＝リザーブ6
console.log("=== 001-1 動く：ピクシス2体なら追加も2つ（赤シンボル計4つ）でリザーブ6で召喚できる ===")
scenario({
    name: "sd27-001-1-two",
    start: { me: { spirits: [{ card: C001, label: "ピクシスA" }, { card: C001, label: "ピクシスB" }], hand: [UX02], reserve: 6 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [`自分.手札: ${getCard(UX02).name} → なし`, `自分.${getCard(UX02).name}.場所: なし → アルティメット`],
    ignore: sm(getCard(UX02).name),
})
console.log("=== 001-1 動かない：ピクシス1体なら追加は1つだけ（赤2つ）で、リザーブ6では足りない ===")
scenario({
    name: "sd27-001-1-one",
    start: { me: { spirits: [{ card: C001 }], hand: [UX02], reserve: 6 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== 001-1 動かない：スピリットカードの召喚には足さない（ディノハウンド：コスト2・軽減赤赤・Lv1は2コア） ===")
scenario({
    name: "sd27-001-1-spirit",
    start: { me: { spirits: [{ card: C001 }], hand: [DINO], reserve: 2 } },
    steps(t) {
        // 赤シンボル1つ → コスト1＋2コア＝3。追加されるなら 0＋2＝2 で通ってしまう
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== 001-1 動かない：相手が召喚するときは足さない（相手のスピリットの赤シンボル1つだけ） ===")
scenario({
    name: "sd27-001-1-opp",
    start: { turn: "opp", me: { spirits: [{ card: C001 }] }, opp: { spirits: [{ card: VAN }], hand: [U005], reserve: 2 } },
    steps(t) {
        t.actRejected("opp", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== 001-1 動かない：召喚が終われば追加したシンボルは戻る（続けてディノハウンドを召喚するときは足さない） ===")
scenario({
    name: "sd27-001-1-restore",
    start: { me: { spirits: [{ card: C001 }], hand: [U005, DINO], reserve: 4 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 }) // コスト1＋1コア＝2。リザーブ2が残る
        // ディノハウンドの手札の番号は 0 に詰まる。シンボル1つ → 3 が要る。残り2では足りない
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [`自分.手札: ${nm(U005, DINO)} → ${nm(DINO)}`, `自分.${getCard(U005).name}.場所: なし → アルティメット`],
    ignore: sm(getCard(U005).name),
})
console.log("=== 001-1 動かない：手札にあるピクシスには効かない（場には赤シンボルのロクケラトプスだけ） ===")
scenario({
    name: "sd27-001-1-inhand",
    start: { me: { spirits: [{ card: VAN }], hand: [C001, U005], reserve: 2 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 1 })
    },
    expect: [],
})

// ---- 001-2 Lv2･Lv3『自分のメインステップ』手札の光導スピリットカードすべてをコスト5にする ----
const L8 = light(8, "光導コスト8")
const L8R = light(8, "光導コスト8軽減", ["red", "red"])
const P8 = plain(8, "非光導コスト8")
const LB8 = lightBrave("光導ブレイヴ8", false, 8)
console.log("=== 001-2 動く：Lv2 のメインステップで手札の光導スピリット（コスト8）がコスト5になり、リザーブ6（5＋1コア）で召喚できる ===")
scenario({
    name: "sd27-001-2-ok",
    start: { me: { spirits: [{ card: C001, cores: 2 }], hand: [L8], reserve: 6 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [`自分.手札: ${nm(L8)} → なし`, `自分.${getCard(L8).name}.場所: なし → フィールド`],
    ignore: sm(getCard(L8).name),
})
console.log("=== 001-2 動く：コスト5にしたうえで軽減シンボルでさらに下がる（赤2つ→コスト3＋1コア＝リザーブ4） ===")
scenario({
    name: "sd27-001-2-reduce",
    start: { me: { spirits: [{ card: C001, cores: 2 }, { card: VAN }], hand: [L8R], reserve: 4 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [`自分.手札: ${nm(L8R)} → なし`, `自分.${getCard(L8R).name}.場所: なし → フィールド`],
    ignore: sm(getCard(L8R).name),
})
console.log("=== 001-2 動かない：Lv1 では効かず、リザーブ6では召喚できない ===")
scenario({
    name: "sd27-001-2-lv1",
    start: { me: { spirits: [{ card: C001, cores: 1 }], hand: [L8], reserve: 6 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== 001-2 動かない：Lv2 のピクシスのコアを外して Lv1 に戻せば、コストは元に戻る ===")
scenario({
    name: "sd27-001-2-back-to-lv1",
    start: { me: { spirits: [{ card: C001, cores: 2 }], hand: [L8], reserve: 6 } },
    steps(t) {
        t.act("me", { type: "moveCore", instanceId: t.id(N001), direction: "remove" })
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [`自分.${N001}.コア: 2 → 1`, `自分.${N001}.Lv: 2 → 1`, `自分.${N001}.BP: 3000 → 2000`, "自分.リザーブ: 6 → 7"],
    ignore: /トラッシュのコア/,
})
console.log("=== 001-2 動かない：系統が光導でないスピリットカード・光導のブレイヴカードは変わらない ===")
scenario({
    name: "sd27-001-2-others",
    start: { me: { spirits: [{ card: C001, cores: 2 }], hand: [P8, LB8], reserve: 6 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
        t.actRejected("me", { type: "summon", handIndex: 1 })
    },
    expect: [],
})

// ---- 002-1 手札の光導スピリット／神星アルティメットを好きなだけオープンして手元に置くことで、1枚につき1枚ドロー ----
const A = light(6, "光導スピリットA")
const Bb = light(6, "光導スピリットB")
const PLAIN6 = plain(6, "非光導スピリット6")
const LBR = lightBrave("光導ブレイヴ")
const NA = getCard(A).name
const NB = getCard(Bb).name
const deck5 = Array.from({ length: 5 }, () => VAN)
const bella = (hand: string[], deck: string[] = deck5) => ({ interactive: true, me: { hand, deck } })
const nmBella = getCard(C002).name
const bellaIgnore = sm(nmBella)
const summonBella = (t: ScenarioCtx): void => t.act("me", { type: "summon", handIndex: 0 })
console.log("=== 002-1 動く：光導スピリット2枚と神星アルティメット1枚をすべて手元に置き、3枚引く（デッキ5枚） ===")
scenario({
    name: "sd27-002-1-all",
    start: bella([C002, A, Bb, U005]),
    steps(t) {
        summonBella(t)
        drive(t, { cards: [NA, NB, NU] })
        // 手元に置いたカードは手札ではないので召喚できない
        t.actRejected("me", { type: "summon", handIndex: 0, fromTegamoto: true })
    },
    expect: [`自分.手札: ${nm(C002, A, Bb, U005)} → ${nm(VAN, VAN, VAN)}`, "自分.デッキ枚数: 5 → 2", `自分.${nmBella}.場所: なし → フィールド`],
    ignore: bellaIgnore,
})
console.log("=== 002-1 動く：好きなだけ＝1枚だけ置けば1枚引く ===")
scenario({
    name: "sd27-002-1-one",
    start: bella([C002, A, Bb, U005]),
    steps(t) {
        summonBella(t)
        drive(t, { cards: [NA] })
    },
    expect: [`自分.手札: ${nm(C002, A, Bb, U005)} → ${nm(Bb, U005, VAN)}`, "自分.デッキ枚数: 5 → 4", `自分.${nmBella}.場所: なし → フィールド`],
    ignore: bellaIgnore,
})
console.log("=== 002-1 動かない：デッキが1枚なら2枚目は置けない（1枚だけ置いて1枚引く） ===")
scenario({
    name: "sd27-002-1-deck1",
    start: bella([C002, A, Bb], [VAN]),
    steps(t) {
        summonBella(t)
        ans(t, yes)
        pickOneCard(t, NA)
        const pc = t.state.pendingChoice
        assert(pc === null || pc.kind !== "card" || (pc.cardIndices ?? []).length === 0, "デッキ1枚なので2枚目は選べない")
        drive(t, { cards: [] })
    },
    expect: [`自分.手札: ${nm(C002, A, Bb)} → ${nm(Bb, VAN)}`, "自分.デッキ枚数: 1 → 0", `自分.${nmBella}.場所: なし → フィールド`],
    ignore: bellaIgnore,
})
console.log("=== 002-1 動かない：手札に光導スピリット・神星アルティメットが無ければ（光導でないスピリット・光導のブレイヴ・神星でないアルティメット）何も置けず引けない ===")
scenario({
    name: "sd27-002-1-none",
    start: bella([C002, PLAIN6, LBR, OPP_U]),
    steps(t) {
        summonBella(t)
        drive(t, { confirm: false })
    },
    expect: [`自分.手札: ${nm(C002, PLAIN6, LBR, OPP_U)} → ${nm(PLAIN6, LBR, OPP_U)}`, `自分.${nmBella}.場所: なし → フィールド`],
    ignore: bellaIgnore,
})
console.log("=== 002-1 動かない：確認を断れば何も置かず引かない ===")
scenario({
    name: "sd27-002-1-decline",
    start: bella([C002, A]),
    steps(t) {
        summonBella(t)
        drive(t, { confirm: false })
    },
    expect: [`自分.手札: ${nm(C002, A)} → ${nm(A)}`, `自分.${nmBella}.場所: なし → フィールド`],
    ignore: bellaIgnore,
})
console.log("=== 002-1 動かない：確認に答えても0枚で終えれば何も置かず引かない（0枚では発揮しない） ===")
scenario({
    name: "sd27-002-1-zero",
    start: bella([C002, A]),
    steps(t) {
        summonBella(t)
        drive(t, { cards: [] })
    },
    expect: [`自分.手札: ${nm(C002, A)} → ${nm(A)}`, `自分.${nmBella}.場所: なし → フィールド`],
    ignore: bellaIgnore,
})

// ---- 003-1 コスト3以下の自分のスピリットすべては、相手の効果で破壊されたとき疲労状態で残ることができる ----
// 相手の効果の破壊は、相手が手札のクイックサンド・ドラゴンを召喚して BP4000以下のスピリット1体を破壊する
const nmR4 = getCard(R4).name
const opp003 = (spirits: { card: string; label?: string; cores?: number }[]) => ({ turn: "opp" as const, interactive: true, me: { spirits }, opp: { hand: [QSAND] } })
const oppIgnore = /^相手\.|リザーブ|トラッシュのコア/
const qs = (t: ScenarioCtx): void => t.act("opp", { type: "summon", handIndex: 0 })
console.log("=== 003-1 動く：コスト1のスピリットが相手の効果で破壊されるとき、疲労状態で残る ===")
scenario({
    name: "sd27-003-1-remain",
    start: opp003([{ card: C003 }, { card: VAN, label: "守られる側" }]),
    steps(t) {
        qs(t)
        ans(t, pick(t, "守られる側"))
        pickOption(t, 0)
    },
    expect: ["自分.守られる側.疲労: false → true"],
    ignore: oppIgnore,
})
console.log("=== 003-1 動く：このスピリット自身（コスト3）も範囲に入る ===")
scenario({
    name: "sd27-003-1-self",
    start: opp003([{ card: C003 }, { card: VAN, label: "別のスピリット" }]),
    steps(t) {
        qs(t)
        ans(t, pick(t, N003))
        pickOption(t, 0)
    },
    expect: [`自分.${N003}.疲労: false → true`],
    ignore: oppIgnore,
})
console.log("=== 003-1 動かない：確認で残らないと答えたら（選ばなければ）通常どおりトラッシュへ ===")
scenario({
    name: "sd27-003-1-decline",
    start: opp003([{ card: C003 }, { card: VAN, label: "守られる側" }]),
    steps(t) {
        qs(t)
        ans(t, pick(t, "守られる側"))
        ans(t, skip)
    },
    expect: ["自分.守られる側.場所: フィールド → なし", `自分.トラッシュ: なし → ${nm(VAN)}`],
    ignore: oppIgnore,
})
console.log("=== 003-1 動かない：コスト4のスピリットは残れない ===")
scenario({
    name: "sd27-003-1-cost4",
    start: opp003([{ card: C003 }, { card: R4, label: "ワイアーム", cores: 2 }]),
    steps(t) {
        qs(t)
        ans(t, pick(t, "ワイアーム"))
        ans(t, skip)
    },
    expect: ["自分.ワイアーム.場所: フィールド → なし", `自分.トラッシュ: なし → ${nmR4}`],
    ignore: oppIgnore,
})
console.log("=== 003-1 動かない：このスピリットが場にいなければ効かない ===")
scenario({
    name: "sd27-003-1-absent",
    start: opp003([{ card: VAN, label: "守られる側" }, { card: VAN, label: "もう1体" }]),
    steps(t) {
        qs(t)
        ans(t, pick(t, "守られる側"))
        ans(t, skip)
    },
    expect: ["自分.守られる側.場所: フィールド → なし", `自分.トラッシュ: なし → ${nm(VAN)}`],
    ignore: oppIgnore,
})
console.log("=== 003-1 動かない：バトルの BP 比べでの破壊には使えない ===")
scenario({
    name: "sd27-003-1-battle",
    start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: C003 }, { card: VAN, label: "守る側" }] }, opp: { spirits: [{ card: foe(5000), label: "攻撃" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("守る側") })
        t.closeFlash()
    },
    expect: ["自分.守る側.場所: フィールド → なし", `自分.トラッシュ: なし → ${nm(VAN)}`],
    ignore: oppIgnore,
})
console.log("=== 003-1 動かない：自分の効果での破壊（自分のマジックで自分のスピリットを破壊）には使えない ===")
scenario({
    name: "sd27-003-1-own-effect",
    start: {
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: C003 }, { card: VAN, label: "攻撃役" }, { card: VAN, label: "守られる側" }], hand: [SELF_DESTROY] },
        opp: { spirits: [{ card: foe(5000), label: "ブロッカー" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        castAfterBlock(t)
        ans(t, pick(t, "守られる側"))
    },
    expect: ["自分.攻撃役.疲労: false → true", "自分.守られる側.場所: フィールド → なし", `自分.トラッシュ: なし → ${nm(SELF_DESTROY, VAN)}`, `自分.手札: ${nm(SELF_DESTROY)} → なし`],
    ignore: oppIgnore,
})

// ---- 003-2 Lv2『自分のメインステップ』光導スピリットカードを召喚するとき、このスピリットを疲労させて軽減すべてを満たす ----
// 光導六軽減（コスト6・軽減赤3つ）。場の赤シンボルは003の1つだけ：通常はコスト5＋1コア＝6、疲労させれば軽減3でコスト3＋1コア＝リザーブ4
const L6 = light(6, "光導コスト6軽減", ["red", "red", "red"])
const P6 = plain(6, "非光導コスト6軽減", ["red", "red", "red"])
const nmL6 = getCard(L6).name
console.log("=== 003-2 動く：疲労させれば場に赤シンボルが足りなくても軽減すべてを満たしコスト3で召喚できる（リザーブ4） ===")
scenario({
    name: "sd27-003-2-ok",
    start: { me: { spirits: [{ card: C003, cores: 3 }], hand: [L6], reserve: 4 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0, payOffInstanceId: t.id(N003) })
    },
    expect: [`自分.手札: ${nm(L6)} → なし`, `自分.${nmL6}.場所: なし → フィールド`, `自分.${N003}.疲労: false → true`],
    ignore: sm(nmL6),
})
console.log("=== 003-2 動かない：疲労させなければ軽減は満たされず、リザーブ4では召喚できない ===")
scenario({
    name: "sd27-003-2-not-used",
    start: { me: { spirits: [{ card: C003, cores: 3 }], hand: [L6], reserve: 4 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== 003-2 動かない：このスピリットが疲労状態のときは使えない ===")
scenario({
    name: "sd27-003-2-tired",
    start: { me: { spirits: [{ card: C003, cores: 3, rested: true }], hand: [L6], reserve: 4 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0, payOffInstanceId: t.id(N003) })
    },
    expect: [],
})
console.log("=== 003-2 動かない：Lv1 では使えない ===")
scenario({
    name: "sd27-003-2-lv1",
    start: { me: { spirits: [{ card: C003, cores: 1 }], hand: [L6], reserve: 4 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0, payOffInstanceId: t.id(N003) })
    },
    expect: [],
})
console.log("=== 003-2 動かない：光導でないスピリットカードの召喚には使えない ===")
scenario({
    name: "sd27-003-2-not-light",
    start: { me: { spirits: [{ card: C003, cores: 3 }], hand: [P6], reserve: 4 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0, payOffInstanceId: t.id(N003) })
    },
    expect: [],
})

console.log("すべてのチェックに合格しました 🎉（part1125）")
