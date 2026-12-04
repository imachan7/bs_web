// smoke パート1237（BS27 u08：系統つきの追加合体枠・アルティメットだけの指定アタック・ソウル持ちへの付与・ヒットした札の指定）
import { scenario } from "./scenario"
import { SD19_U009, top } from "./sd26red"
import { assert, createGame, createInstance, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { canCombineBraveCount } from "../../shared/summon"
import { matchesDirectedAttackFilter } from "../../shared/block"
import { spiritHasKeyword } from "../../shared/rules/keywordState"
import type { EffectAction } from "../../server/src/type"

const SAGIT = "BS27-X06"
const VIRGO = "BS26-061" // 光導のブレイヴ
const OTHER = "BS26-052" // 光導でないブレイヴ
const HOST = "TEST-U08-HOST"
const VANILLA = "BS01-002"
CARD_DB.set(HOST, { ...getCard(VANILLA), cardId: HOST, name: "コスト8の効果無し", cost: 8 } as never)
assert(getCard(SAGIT).family.includes("光導") && getCard(VIRGO).family.includes("光導") && !getCard(OTHER).family.includes("光導"), "系統の確認")

console.log("=== X06-2：光導のブレイヴは3つまで・光導でないブレイヴは追加できない ===")
for (const second of [VIRGO, OTHER]) {
    const s = createGame("u08-combine", { p1: "a", p2: "b" }, { p1: "red", p2: "red" })
    const host = createInstance(HOST, 1, 3)
    s.players.p1.field.spirits.push(host)
    attachBrave(s, "p1", host, createInstance(SAGIT, 1, 0))
    assert(canCombineBraveCount(s, "p1", host, VIRGO), "X06 と合体中：光導の2つ目は入る")
    if (second === VIRGO) {
        attachBrave(s, "p1", host, createInstance(VIRGO, 1, 0))
        assert(canCombineBraveCount(s, "p1", host, VIRGO), "光導の3つ目は入る")
        attachBrave(s, "p1", host, createInstance(VIRGO, 1, 0))
        assert(!canCombineBraveCount(s, "p1", host, VIRGO), "光導の4つ目は入らない")
    } else {
        assert(!canCombineBraveCount(s, "p1", host, OTHER), "光導でないブレイヴは入らない")
    }
}

console.log("=== X06-3：指定できるのは相手のアルティメットだけ ===")
{
    const s = createGame("u08-designate", { p1: "a", p2: "b" }, { p1: "red", p2: "red" })
    const atk = createInstance(VANILLA, 1, 1)
    const spirit = createInstance(VANILLA, 1, 1)
    const ult = createInstance("SD28-008", 1, 3)
    const filter = { targetFilter: "any" as const, includeUltimate: true as const, ultimateOnly: true as const }
    assert(matchesDirectedAttackFilter(filter, ult, s, "p2", { pid: "p1", inst: atk }) === null, "アルティメットは指定できる")
    assert(matchesDirectedAttackFilter(filter, spirit, s, "p2", { pid: "p1", inst: atk }) !== null, "スピリットは指定できない")
}

console.log("=== 036-2：Lv3 の間だけ、【スピリットソウル】を持つスピリットが【聖命】を得る ===")
for (const cores of [4, 2]) {
    const s = createGame("u08-reiki", { p1: "a", p2: "b" }, { p1: "red", p2: "red" })
    const reiki = createInstance("BS27-036", 1, cores)
    const soul = createInstance("SD27-001", 1, 1)
    const plain = createInstance(VANILLA, 1, 1)
    s.players.p1.field.spirits.push(reiki, soul, plain)
    assert(spiritHasKeyword(s, "p1", soul, "seimei") === (cores === 4), `Lv${cores === 4 ? 3 : 2}：ソウル持ちの【聖命】`)
    assert(!spiritHasKeyword(s, "p1", plain, "seimei"), "ソウルを持たないスピリットには与えない")
}

for (const [hit, guarded] of [["BS01-002", true], ["BS02-049", false]] as const) {
    console.log(`=== 077-1：ヒットした${guarded ? "赤の札を手札に加えてガード" : "赤・緑でない札は手札に加わるがガードにならない"} ===`)
    scenario({
        name: `u08-077-${hit}`,
        start: { turn: "opp", phase: "attack", interactive: true, me: { hand: ["BS27-077"], deck: top(hit), reserve: 8, spirits: [{ card: "BS01-002" }] }, opp: { ultimates: [{ card: SD19_U009, cores: 1, label: "相手のU" }] } },
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("相手のU") })
            for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
                const pc = t.state.pendingChoice
                const opts = pc.options ?? []
                const who = pc.pid === t.me ? "me" : "opp"
                if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: opts.find((o) => o !== "使わない") ?? "" })
                else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
            }
            const me = t.state.players[t.me]
            assert(me.hand.length === 1 && me.hand[0] === hit, `ヒットした札が手札にある ${me.hand.join()}`)
            t.closeFlash()
            if (guarded) t.act("me", { type: "takeLife" })
            else t.actRejected("me", { type: "takeLife" })
        },
        expect: [],
        ignore: /.*/,
    })
}
console.log("すべてのチェックに合格しました 🎉（part1237）")
