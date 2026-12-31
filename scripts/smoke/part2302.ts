// smoke パート2302（BSC34-X02 破壊龍皇ジークフリード・ルドラ／BSC35-005 ローズ・ベリィ。設計 docs/design/BSC34_PARTS_gw2.md の rudra 単位）
// X02-1：《煌臨》の重ね先に「スピリットかアルティメット」（onto:"spiritOrUltimate"）。X02-2：煌臨時の5体コア除去で、
// 消滅した個体自身の『消滅時』を止める（suppressVanishedOwnEffects）。X02-3：5体破壊のブロック制限（blockCost）。
// 35-005-3：星麗かアブソリューツのときだけボイドからコア3個（stackedOnto の team）。35-005-4：アタック・ブロック時のターン1回回復。
import { assert, getCard, resolveAction } from "./helpers"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const RUDRA = "BSC34-X02"
const ELEC = "BSC35-005"
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・効果なし）
const C5_SPIRIT = "BS03-020" // メガ・ハンプダンプ（紫・コスト5・効果なし）
const C4_SPIRIT = "BS03-018" // ダークレイス（紫・コスト4・効果なし）
const C5_ULT = "BS24-062" // アルティメット・ダークウィッチ（紫・コスト5）
const C4_ULT = "BS24-061" // アルティメット・シャ・ズー（紫・コスト4）
const WATCH = "BS28-036" // カチカチウサギ（黄・コスト2。相手による消滅時に自分がドロー）
const ABSOLUTE = "BSC16-011" // ［パペットアイドル］ヒルダ・マーガレット（黄・コスト6・【アブソリューツ】・星麗なし）
const SEIREI = "SD50-002" // ［天の川コズミックコーデ］霧矢あおい（黄・コスト6・系統「星麗」・チームなし）
const PLAIN = "BS02-074" // 風船魔人バーバル（黄・コスト6・効果なし・チームなし）

// 前提：テストに使うカードの種別・色・コスト・チーム・系統を機械的に確かめる
{
    assert(getCard(RUDRA).name === "破壊龍皇ジークフリード・ルドラ" && getCard(RUDRA).type === "spirit", "RUDRA は破壊龍皇ルドラのスピリット")
    assert(getCard(ELEC).name === "［スターフェス］ローズ・ベリィ" && getCard(ELEC).type === "spirit", "ELEC はローズ・ベリィのスピリット")
    assert(getCard(VANILLA).type === "spirit" && getCard(VANILLA).cost === 1, "VANILLA はコスト1のスピリット")
    assert(getCard(C5_SPIRIT).type === "spirit" && getCard(C5_SPIRIT).cost === 5 && getCard(C5_SPIRIT).colors.includes("purple"), "C5_SPIRIT は紫のコスト5スピリット")
    assert(getCard(C4_SPIRIT).type === "spirit" && getCard(C4_SPIRIT).cost === 4, "C4_SPIRIT はコスト4スピリット")
    assert(getCard(C5_ULT).type === "ultimate" && getCard(C5_ULT).cost === 5, "C5_ULT はコスト5アルティメット")
    assert(getCard(C4_ULT).type === "ultimate" && getCard(C4_ULT).cost === 4, "C4_ULT はコスト4アルティメット")
    assert(getCard(WATCH).type === "spirit" && getCard(WATCH).cost === 2, "WATCH はコスト2スピリット")
    assert((getCard(ABSOLUTE).team ?? []).includes("アブソリューツ") && !(getCard(ABSOLUTE).family ?? []).includes("星麗"), "ABSOLUTE はアブソリューツで星麗なし")
    assert((getCard(SEIREI).family ?? []).includes("星麗") && !(getCard(SEIREI).team ?? []).length, "SEIREI は星麗でチームなし")
    assert(getCard(PLAIN).cost === 6 && !(getCard(PLAIN).team ?? []).length && !(getCard(PLAIN).family ?? []).includes("星麗"), "PLAIN はコスト6で星麗もチームもない")
}

// 重ねる（煌臨）の前に、攻撃を宣言してフラッシュを自分の手に渡す
const flashToMe = (t: ScenarioCtx): void => {
    if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
}
// 選択（kind:"target"）に、wanted の順に答える。候補に無い・選び終えたものは飛ばす。残りが無ければ選び終える
const pickTargets = (t: ScenarioCtx, wanted: string[]): void => {
    const picked = new Set<string>()
    for (let i = 0; i < 16 && t.state.pendingChoice !== null; i++) {
        const pc = t.state.pendingChoice
        const side = pc.pid === t.me ? "me" : "opp"
        if (pc.kind !== "target") break
        const next = wanted.find((id) => !picked.has(id) && pc.candidates.includes(id))
        if (next === undefined) {
            t.act(side, { type: "resolveChoice" })
            continue
        }
        picked.add(next)
        t.act(side, { type: "resolveChoice", instanceId: next })
    }
}
const oppSpiritIds = (t: ScenarioCtx): string[] => t.state.players[t.opp].field.spirits.map((x) => x.instanceId)
const oppUltIds = (t: ScenarioCtx): string[] => t.state.players[t.opp].field.ultimates.map((x) => x.instanceId)

console.log("=== 1. X02-1：重ねる先はコスト5のスピリットかアルティメット ===")
scenario({
    name: "x02-1 コスト5のスピリットに重ねられる",
    start: { phase: "attack", me: { soulCore: "リザーブ", hand: [RUDRA], spirits: [{ card: C5_SPIRIT, label: "H" }, { card: VANILLA, label: "A" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("A") })
        flashToMe(t)
        t.act("me", { type: "kourin", handIndex: 0, targetInstanceId: t.id("H") })
        assert(t.inst("H").cardId === RUDRA, "X02-1: コスト5のスピリットに重ねた")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "x02-1 コスト5のアルティメットに重ねられる",
    start: { phase: "attack", me: { soulCore: "リザーブ", hand: [RUDRA], spirits: [{ card: VANILLA, label: "A" }], ultimates: [{ card: C5_ULT, label: "U" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("A") })
        flashToMe(t)
        t.act("me", { type: "kourin", handIndex: 0, targetInstanceId: t.id("U") })
        assert(t.inst("U").cardId === RUDRA, "X02-1: コスト5のアルティメットに重ねた")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "x02-1 コスト4のスピリット・アルティメットには重ねられない",
    start: { phase: "attack", me: { soulCore: "リザーブ", hand: [RUDRA], spirits: [{ card: C4_SPIRIT, label: "H" }, { card: VANILLA, label: "A" }], ultimates: [{ card: C4_ULT, label: "U" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("A") })
        flashToMe(t)
        t.actRejected("me", { type: "kourin", handIndex: 0, targetInstanceId: t.id("H") })
        t.actRejected("me", { type: "kourin", handIndex: 0, targetInstanceId: t.id("U") })
        assert(t.inst("H").cardId === C4_SPIRIT && t.inst("U").cardId === C4_ULT, "X02-1: コスト4は重ねられず元のまま")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "x02-1 ソウルコアが無いと重ねられない",
    start: { phase: "attack", me: { hand: [RUDRA], spirits: [{ card: C5_SPIRIT, label: "H" }, { card: VANILLA, label: "A" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("A") })
        flashToMe(t)
        t.actRejected("me", { type: "kourin", handIndex: 0, targetInstanceId: t.id("H") })
        assert(t.inst("H").cardId === C5_SPIRIT, "X02-1: ソウルコアが無ければ重ねられない")
    },
    expect: [], ignore: /.*/,
})

console.log("=== 2. X02-2：煌臨時に相手の5体のコア3個ずつをリザーブへ。消滅した個体自身の『消滅時』は発揮しない ===")
const x02Start = {
    phase: "attack" as const,
    interactive: true,
    me: { soulCore: "リザーブ", hand: [RUDRA], spirits: [{ card: C5_SPIRIT, label: "H" }, { card: VANILLA, label: "A" }] },
    opp: {
        spirits: [
            { card: WATCH, label: "W", cores: 3 },
            { card: VANILLA, label: "V1", cores: 3 },
            { card: VANILLA, label: "V2", cores: 3 },
            { card: VANILLA, label: "V3", cores: 5 },
            { card: VANILLA, label: "K", cores: 5 },
        ],
        ultimates: [{ card: C5_ULT, label: "U", cores: 3 }],
    },
}
scenario({
    name: "x02-2 5体を選んでコア3個ずつ。消滅時は発揮せず、残ったコアはそのまま",
    start: x02Start,
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("A") })
        flashToMe(t)
        const oppHandBefore = t.state.players[t.opp].hand.length
        const L = { W: t.id("W"), V1: t.id("V1"), V2: t.id("V2"), V3: t.id("V3"), K: t.id("K"), U: t.id("U"), H: t.id("H") }
        t.act("me", { type: "kourin", handIndex: 0, targetInstanceId: t.id("H") })
        pickTargets(t, [L.W, L.V1, L.V2, L.U, L.V3])
        const opp = t.state.players[t.opp]
        assert(!oppSpiritIds(t).includes(L.W) && !oppSpiritIds(t).includes(L.V1) && !oppSpiritIds(t).includes(L.V2), "X02-2: 選んだ消滅個体が場から消えた")
        assert(!oppUltIds(t).includes(L.U), "X02-2: 選んだアルティメットが消えた")
        assert(t.inst("V3").cores === 2, "X02-2: 残ったコアが残る個体はそのまま（5→2）")
        assert(t.inst("K").cores === 5, "X02-2: 選ばなかった個体は変わらない")
        assert(opp.reserve === 10 + 3 + 3 + 3 + 3 + 3, `X02-2: 持ち主のリザーブへコア3個ずつ（reserve=${opp.reserve}）`)
        assert(opp.hand.length === oppHandBefore, "X02-2: 消滅時の『ドロー』（カチカチウサギ）は発揮しない")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "x02-2 同じカードを別の効果で消滅させたときは『消滅時』が発揮する（対照）",
    start: { phase: "main", me: { spirits: [{ card: VANILLA, label: "A" }] }, opp: { spirits: [{ card: WATCH, label: "W", cores: 3 }] } },
    steps(t) {
        const before = t.state.players[t.opp].hand.length
        resolveAction(t.state, t.me, null, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", count: 3, filter: { nameIs: "カチカチウサギ" } }, undefined, undefined, "magic")
        assert(t.state.players[t.opp].hand.length === before + 1, "X02-2（対照）: 別の効果による消滅では『消滅時』のドローが出る")
    },
    expect: [], ignore: /.*/,
})

console.log("=== 3. X02-3：相手はブロックする個体以外に5体を破壊しなければブロックできない（Lv2以上） ===")
scenario({
    name: "x02-3 ブロックする個体のほかに5体いればブロックでき、5体が破壊される",
    start: {
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: RUDRA, label: "R", cores: 3 }] },
        opp: { spirits: [{ card: VANILLA, label: "B" }, { card: VANILLA, label: "O1" }, { card: VANILLA, label: "O2" }, { card: VANILLA, label: "O3" }, { card: VANILLA, label: "O4" }, { card: VANILLA, label: "O5" }] },
    },
    steps(t) {
        const O = ["O1", "O2", "O3", "O4", "O5"].map((l) => t.id(l))
        t.act("me", { type: "attack", instanceId: t.id("R") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("B") })
        pickTargets(t, O)
        t.closeFlash()
        assert(O.every((id) => !oppSpiritIds(t).includes(id)), "X02-3: ブロックのために5体が破壊された")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "x02-3 ブロックする個体を入れて5体だけならブロックできない",
    start: {
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: RUDRA, label: "R", cores: 3 }] },
        opp: { spirits: [{ card: VANILLA, label: "B" }, { card: VANILLA, label: "O1" }, { card: VANILLA, label: "O2" }, { card: VANILLA, label: "O3" }, { card: VANILLA, label: "O4" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("R") })
        t.closeFlash()
        t.actRejected("opp", { type: "block", instanceId: t.id("B") })
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "x02-3 Lv1では制限がない（5体がいなくてもブロックできる）",
    start: {
        phase: "attack",
        me: { spirits: [{ card: RUDRA, label: "R", cores: 1 }] },
        opp: { spirits: [{ card: VANILLA, label: "B" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("R") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("B") })
    },
    expect: [], ignore: /.*/,
})

console.log("=== 4. BSC35-005-3：召喚時／煌臨時に疲労の相手スピリット2体をデッキの下へ。星麗かアブソリューツに煌臨していたときだけボイドからコア3個 ===")
const elecOppStart = {
    spirits: [{ card: VANILLA, label: "R1", rested: true }, { card: VANILLA, label: "R2", rested: true }, { card: VANILLA, label: "N" }],
    ultimates: [{ card: C5_ULT, label: "UR", rested: true }],
}
const kourinElec = (host: string, hostCard: string, expectCores: number | null, name: string) =>
    scenario({
        name,
        start: { phase: "attack", interactive: true, me: { soulCore: "リザーブ", hand: [ELEC], spirits: [{ card: hostCard, label: "H" }] }, opp: elecOppStart },
        steps(t) {
            const I = { R1: t.id("R1"), R2: t.id("R2"), N: t.id("N"), UR: t.id("UR") }
            t.act("me", { type: "attack", instanceId: t.id("H") })
            flashToMe(t)
            t.act("me", { type: "kourin", handIndex: 0, targetInstanceId: t.id(host) })
            pickTargets(t, [I.R1, I.R2])
            assert(!oppSpiritIds(t).includes(I.R1) && !oppSpiritIds(t).includes(I.R2), "35-005-3: 疲労状態の相手のスピリット2体が場から消えた")
            assert(oppSpiritIds(t).includes(I.N) && oppUltIds(t).includes(I.UR), "35-005-3: 回復状態のスピリットとアルティメットは残る")
            assert(t.state.players[t.opp].deck.length === 42, "35-005-3: 2体がデッキの下に戻った")
            if (expectCores !== null) assert(t.inst(host).cores === expectCores, `35-005-3: 煌臨先にボイドからコア3個（cores=${t.inst(host).cores}）`)
        },
        expect: [], ignore: /.*/,
    })
kourinElec("H", ABSOLUTE, 4, "35-005-3 【アブソリューツ】だけ（星麗なし）→ コア3個が置かれる")
kourinElec("H", SEIREI, 4, "35-005-3 星麗だけ（チームなし）→ コア3個が置かれる")
kourinElec("H", PLAIN, 1, "35-005-3 どちらも無い → コアは置かれない")

// 35-005-3：普通に召喚したとき（《煌臨》していない）は②を行わない
scenario({
    name: "35-005-3 普通に召喚したときは疲労の相手2体だけ戻り、コアは置かれない",
    start: { phase: "main", interactive: true, me: { hand: [ELEC], spirits: [{ card: VANILLA, label: "A" }] }, opp: elecOppStart },
    steps(t) {
        const I = { R1: t.id("R1"), R2: t.id("R2") }
        t.act("me", { type: "summon", handIndex: 0 })
        pickTargets(t, [I.R1, I.R2])
        assert(!oppSpiritIds(t).includes(I.R1) && !oppSpiritIds(t).includes(I.R2), "35-005-3（召喚時）: 疲労状態の相手2体が戻った")
        assert(t.inst("A").cores === 1, "35-005-3（召喚時）: 召喚では②のコアは置かれない")
    },
    expect: [], ignore: /.*/,
})

console.log("=== 5. BSC35-005-4：アタック時に、ターン1回だけ回復する ===")
scenario({
    name: "35-005-4 Lv2：1回目のアタックで回復し、同じターンの2回目のアタックでは回復しない",
    start: { phase: "attack", me: { spirits: [{ card: ELEC, label: "E", cores: 2 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("E") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.inst("E").isRested === false, "35-005-4: 1回目のアタックで回復した")
        t.act("me", { type: "attack", instanceId: t.id("E") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.inst("E").isRested === true, "35-005-4: 同じターンの2回目のアタックでは回復しない")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "35-005-4 Lv1では回復しない",
    start: { phase: "attack", me: { spirits: [{ card: ELEC, label: "E", cores: 1 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("E") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.inst("E").isRested === true, "35-005-4（Lv1）: 回復しない")
    },
    expect: [], ignore: /.*/,
})

scenario({
    name: "35-005-4 ブロック時の誘発（Lv2）：相手のアタックにブロックしても、立っていれば状態は変わらない",
    start: { phase: "attack", turn: "opp", me: { spirits: [{ card: ELEC, label: "E", cores: 2 }] }, opp: { spirits: [{ card: VANILLA, label: "A" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("A") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("E") })
        t.closeFlash()
        assert(t.inst("E").isRested === false, "35-005-4（ブロック）: ブロックした後も立っている（onBlock の回復は発火している。見えるのは立ったままの状態だけ）")
    },
    expect: [], ignore: /.*/,
})

console.log("すべてのチェックに合格しました 🎉（part2302）")
