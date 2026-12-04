// smoke パート1236（BS27 u07：復活の破壊者の種別（038-2）・Uトリガー2ヒットでの貸与（X05-3）・相手のアルティメットだけを破壊（070-2））
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const DRURY = "BS27-038"
const LEAN = "BS27-X05"
const BALLISTA = "BS27-070"
const VAN = "BS01-002"
const HOST = "TEST-U07-HOST"
const BRAVE = "TEST-U07-BRAVE"
const ULT = "TEST-U07-ULT"
const WALL = "TEST-U07-WALL"
const WALLU = "TEST-U07-WALLU"
CARD_DB.set(ULT, { ...getCard("SD28-008"), cardId: ULT, name: "効果の無いU", effects: [], levels: [{ level: 3, cores: 1, bp: 20000 }] } as never)
CARD_DB.set(HOST, { ...getCard(VAN), cardId: HOST, name: "コスト8の効果無し", cost: 8, levels: [{ level: 1, cores: 1, bp: 15000 }] } as never)
CARD_DB.set(WALL, { ...getCard(VAN), cardId: WALL, name: "壁", effects: [] } as never)
CARD_DB.set(WALLU, { ...getCard(ULT), cardId: WALLU, name: "壁U", effects: [], levels: [{ level: 3, cores: 1, bp: 1000 }] } as never)
CARD_DB.set(BRAVE, { ...getCard("CP14-X10"), cardId: BRAVE, name: "効果の無いブレイヴ", effects: [] } as never)
assert(getCard(DRURY).name === "妖精傭兵ドルリー" && getCard(LEAN).name === "アルティメット・リーン" && getCard(BALLISTA).name === "天空を貫くバリスタ", "カードの確認")

function answers(t: ScenarioCtx): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else if (pc.kind === "target") t.act(who, { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : {}) })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}
const ignore = /.*/

for (const ult of [true, false]) {
    console.log(`=== 038-2：${ult ? "BPを比べ相手のアルティメットに破壊されたら疲労状態で残る" : "相手のスピリットに破壊されたら残らない"} ===`)
    scenario({
        name: `u07-038-2-${ult}`,
        start: {
            turn: "opp",
            phase: "attack",
            me: { spirits: [{ card: DRURY, label: "ドルリー" }] },
            opp: ult ? { ultimates: [{ card: ULT, label: "攻撃役" }] } : { spirits: [{ card: HOST, label: "攻撃役" }] },
        },
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            t.act("me", { type: "block", instanceId: t.id("ドルリー") })
            t.closeFlash()
            answers(t)
            const f = t.state.players[t.me].field.spirits
            assert(ult ? f.length === 1 && f[0]!.isRested : f.length === 0, "ドルリーの行き先")
        },
        expect: [],
        ignore,
    })
}

for (const hits of [2, 1]) {
    console.log(`=== X05-3：Uトリガーが${hits}回ヒットで${hits === 2 ? "このターンの間アルティメットへ復活を貸す" : "貸さない"} ===`)
    scenario({
        name: `u07-x05-3-${hits}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { ultimates: [{ card: LEAN, label: "攻撃役" }] },
            // コスト8は6以上なのでヒットしない。先頭の2枚のうち1枚だけコスト1にして1回ヒットを作る
            opp: { ultimates: [{ card: ULT, label: "壁" }], spirits: [{ card: WALL, label: "指定される1" }, { card: WALL, label: "指定される2" }], deck: hits === 2 ? Array.from({ length: 40 }, () => VAN) : [VAN, HOST, ...Array.from({ length: 38 }, () => HOST)] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            answers(t)
            assert(t.state.players[t.me].turnVirtualInstances.length === (hits === 2 ? 1 : 0), "貸与された仮想発生源の数")
            // ブロックできない指定を外して、BP20000 のアルティメットに負ける
            t.state.timedEffects = []
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("壁") })
            t.closeFlash()
            answers(t)
            const left = t.state.players[t.me].field.ultimates
            assert(hits === 2 ? left.length === 1 && !left[0]!.isRested : left.length === 0, "BPを比べて負けたリーンの行き先")
        },
        expect: [],
        ignore,
    })
}

for (const ult of [true, false]) {
    console.log(`=== 070-2：合体スピリットが${ult ? "相手のアルティメットだけを破壊すると相手のライフのコアがリザーブへ" : "相手のスピリットだけを破壊しても発揮しない"} ===`)
    scenario({
        name: `u07-070-2-${ult}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { spirits: [{ card: HOST, label: "攻撃役", brave: { card: BRAVE } }], nexuses: [{ card: BALLISTA, cores: 2 }] },
            opp: ult ? { ultimates: [{ card: WALLU, label: "壁" }] } : { spirits: [{ card: WALL, label: "壁" }] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("壁") })
            t.closeFlash()
            answers(t)
            assert(t.state.players[t.opp].life === (ult ? 4 : 5), `相手のライフ ${t.state.players[t.opp].life}`)
            assert(t.state.players[t.opp].reserve >= (ult ? 1 : 0), "相手のリザーブ")
        },
        expect: [],
        ignore,
    })
}

for (const id of ["P13-28", "BS18-046"]) {
    const e = getCard(id).effects.find((x) => x.kind === "fieldEvent")
    assert(e?.kind === "fieldEvent" && JSON.stringify(e.partnerFilter) === '{"kinds":["spirit"]}', `${id} は相手のスピリットだけを破壊したとき`)
}

console.log("すべてのチェックに合格しました 🎉（part1236）")
