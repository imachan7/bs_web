// smoke パート1231（BS27 u02：下のカード1枚につくコスト減・下のカード合計より少ないコアのネクサス停止・自身のコアを払うアタック/ブロック）
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import { instBaseCost, nexusEffectsDisabledFor } from "../../shared/rules"
import { refreshLevelAsOverrides } from "../../server/src/logic/EffectModules"

const SAND = "BS27-009"
const SNAKE = "BS27-012"
const ARIOK = "BS27-013"
const VAN = "BS01-002"
const ARMOR = "BS04-034"
const NEXUS = "BS01-098"
const ULT = "TEST-U02-ULT"
CARD_DB.set(ULT, { ...getCard("SD28-008"), cardId: ULT, name: "効果の無いU", effects: [], levels: [{ level: 3, cores: 1, bp: 1000 }] } as never)
assert(getCard(SAND).name === "サンド・デーモン" && getCard(SNAKE).name === "蛇神官プリースネーク" && getCard(ARIOK).name === "堕天騎士アリオク" && getCard(ARMOR).name === "ヴィゾフニル", "カードの確認")
const ignore = /.*/

const answers = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0]): void => {
    for (let i = 0; i < 10 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "target") t.act(who, { type: "resolveChoice", instanceId: pc.candidates![0]! })
        else if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}

console.log("=== 009-1：相手のアルティメットのコストが下のカード1枚につき-1。0未満にならず、自分のUとスピリットは変わらない ===")
scenario({
    name: "u02-009",
    start: { turn: "me", phase: "main", me: { spirits: [{ card: SAND, label: "砂", cores: 3 }], ultimates: [{ card: ULT, label: "自U" }] }, opp: { ultimates: [{ card: ULT, label: "敵U" }], spirits: [{ card: VAN, label: "敵S" }] } },
    steps(t) {
        const base = getCard(ULT).cost
        for (const l of ["敵U", "敵S", "自U"]) t.inst(l).underCards = [VAN, VAN]
        refreshLevelAsOverrides(t.state)
        assert(instBaseCost(t.inst("敵U")) === base - 2, "敵Uは下2枚で-2")
        assert(instBaseCost(t.inst("自U")) === base, "自分のUは変わらない")
        assert(instBaseCost(t.inst("敵S")) === getCard(VAN).cost, "スピリットは変わらない")
        t.inst("敵U").underCards = Array(20).fill(VAN)
        refreshLevelAsOverrides(t.state)
        assert(instBaseCost(t.inst("敵U")) === 0, "0未満にならない")
    },
    expect: [],
    ignore,
})

console.log("=== 012-3：コアが下のカード合計より少ない相手のネクサスだけ止まる（同数は止めない・Lv1は働かない） ===")
for (const [cores, lv, stopped] of [[2, 2, true], [3, 2, false], [2, 1, false]] as const) {
    scenario({
        name: `u02-012-3-${cores}-${lv}`,
        start: { turn: "me", phase: "main", me: { spirits: [{ card: SNAKE, label: "蛇", cores: lv === 1 ? 1 : 2 }] }, opp: { spirits: [{ card: VAN, label: "敵S" }], ultimates: [{ card: ULT, label: "敵U" }], nexuses: [{ card: NEXUS, label: "N", cores }] } },
        steps(t) {
            t.inst("敵S").underCards = [VAN]
            t.inst("敵U").underCards = [VAN, VAN]
            assert(nexusEffectsDisabledFor(t.state, t.opp, t.inst("N")) === stopped, `コア${cores}・Lv${lv} 止まる=${stopped}`)
        },
        expect: [],
        ignore,
    })
}

console.log("=== 012-2：下にカードのある相手のスピリットのアタックでライフが減ったら破壊できる。下に無ければ出ない ===")
for (const n of [1, 0]) {
    scenario({
        name: `u02-012-2-${n}`,
        start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: SNAKE, label: "蛇", cores: 2 }] }, opp: { spirits: [{ card: VAN, label: "敵S" }] } },
        steps(t) {
            t.inst("敵S").underCards = Array(n).fill(VAN)
            t.act("opp", { type: "attack", instanceId: t.id("敵S") })
            t.closeFlash()
            t.act("me", { type: "takeLife" } as never)
            answers(t)
            assert(t.state.players[t.opp].field.spirits.length === (n > 0 ? 0 : 1), n > 0 ? "破壊された" : "破壊されない")
        },
        expect: [],
        ignore,
    })
}

console.log("=== 013-2：下にカードのある相手はアタック/ブロックで自分のコア1個を払う。装甲・下が無い・Lv1は払わない ===")
for (const [card, under, lv, pays] of [[VAN, 1, 2, true], [VAN, 0, 2, false], [ARMOR, 1, 2, false], [VAN, 1, 1, false]] as const) {
    const tag = `${card}-${under}-${lv}`
    scenario({
        name: `u02-013-atk-${tag}`,
        start: { turn: "opp", phase: "attack", me: { spirits: [{ card: ARIOK, label: "騎", cores: lv === 1 ? 1 : 2 }] }, opp: { spirits: [{ card, label: "敵S", cores: 3 }] } },
        steps(t) {
            t.inst("敵S").underCards = Array(under).fill(VAN)
            t.act("opp", { type: "attack", instanceId: t.id("敵S") })
            assert(t.inst("敵S").cores === (pays ? 2 : 3), `アタックのコア ${pays ? 2 : 3}`)
        },
        expect: [],
        ignore,
    })
    scenario({
        name: `u02-013-blk-${tag}`,
        start: { turn: "me", phase: "attack", me: { spirits: [{ card: VAN, label: "攻" }, { card: ARIOK, label: "騎", cores: lv === 1 ? 1 : 2 }] }, opp: { spirits: [{ card, label: "敵S", cores: 3 }] } },
        steps(t) {
            t.inst("敵S").underCards = Array(under).fill(VAN)
            t.act("me", { type: "attack", instanceId: t.id("攻") })
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("敵S") })
            assert(t.inst("敵S").cores === (pays ? 2 : 3), `ブロックのコア ${pays ? 2 : 3}`)
        },
        expect: [],
        ignore,
    })
}
scenario({
    name: "u02-013-重複でコア不足（Q4928）",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: ARIOK, label: "騎", cores: 2 }, { card: ARIOK, label: "騎2", cores: 2 }] }, opp: { spirits: [{ card: VAN, label: "敵S", cores: 1 }] } },
    steps(t) {
        t.inst("敵S").underCards = [VAN]
        t.actRejected("opp", { type: "attack", instanceId: t.id("敵S") })
    },
    expect: [],
    ignore,
})

console.log("=== 013-2：コア1個ではアタックもブロックもできない（払うと消滅する。同じ文の公式 Q13447・Q7029「消滅するスピリットではブロックできません」） ===")
scenario({
    name: "u02-013-消滅-attack",
    start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: ARIOK, label: "ア", cores: 3 }] }, opp: { spirits: [{ card: VAN, label: "敵S", cores: 1 }] } },
    steps(t) {
        t.inst("敵S").underCards = [VAN]
        t.actRejected("opp", { type: "attack", instanceId: t.id("敵S") })
        assert(t.state.players[t.opp].field.spirits.length === 1 && t.state.battle === null, "attack：宣言不可で場に残る")
    },
    expect: [],
    ignore,
})
scenario({
    name: "u02-013-消滅-block",
    start: { turn: "me", phase: "attack", interactive: true, me: { spirits: [{ card: ARIOK, label: "ア", cores: 3 }] }, opp: { spirits: [{ card: VAN, label: "敵S", cores: 1 }] } },
    steps(t) {
        t.inst("敵S").underCards = [VAN]
        t.act("me", { type: "attack", instanceId: t.id("ア") })
        t.closeFlash()
        t.actRejected("opp", { type: "block", instanceId: t.id("敵S") })
        assert(t.state.players[t.opp].field.spirits.length === 1 && t.inst("敵S").cores === 1, "block：宣言できず、コアも減らない")
        t.inst("敵S").cores = 2
        t.act("opp", { type: "block", instanceId: t.id("敵S") })
        assert(t.inst("敵S").cores === 1, "block：コア2個なら1個払ってブロックできる")
    },
    expect: [],
    ignore,
})

console.log("=== 012-1・013-1：相手の効果で戻らない／破壊されない（定義の確認） ===")
assert(getCard(SNAKE).effects.some((e) => e.kind === "immunityGrant" && e.against === "bounce") && getCard(ARIOK).effects.filter((e) => e.kind === "immunityGrant").length === 2, "免疫の定義")

console.log("=== 013-2：Lv1 に2個要るスピリット（BS07-004）は、コア2個でも払うと消滅するので宣言できない。3個ならできる ===")
for (const cores of [2, 3]) {
    scenario({
        name: `u02-013-維持2-コア${cores}`,
        start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: ARIOK, label: "ア", cores: 3 }] }, opp: { spirits: [{ card: "BS07-004", label: "敵S", cores }] } },
        steps(t) {
            t.inst("敵S").underCards = [VAN]
            const go = { type: "attack" as const, instanceId: t.id("敵S") }
            if (cores === 2) t.actRejected("opp", go)
            else t.act("opp", go)
            assert(t.inst("敵S").cores === 2, `コア${cores}個：${cores === 2 ? "宣言できず減らない" : "1個払ってアタックできる"}`)
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1231）")
