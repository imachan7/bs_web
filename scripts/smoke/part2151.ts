// smoke パート2151（BSC35・P19 u13：F3435-22 BSC35-X04 / F3435-23 BSC35-XA03 / F3435-26 P19-13）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    resolveMagic,
} from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { activateBurstCard } from "../../server/src/logic/keywords/burst"
import { tegamotoCardsBanned, tegamotoEffectsBanned } from "../../shared/rules/tegamotoBan"
import { tegamotoFaceDownUsageOptions, tegamotoUsageOptions } from "../../shared/rules/handUsage"

const X04 = "BSC35-X04" // ［天秤女王］リヴィー・ラ・フォーレム（CoZ12）
const XA03 = "BSC35-XA03" // ［マテリアルサファイアコーデ］湊 みお（コスト6）
const P19 = "P19-13" // ユナイトカウンター

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・赤軽減1・BP1000）
const DRAW_SPIRIT = "BS01-038" // スケル・バイパー（召喚時1ドロー・BP3000）
const COST0 = "BSC22-001" // ゴラドン（印刷コスト0・BP2000）
const BRAVE = "BS30-059" // 星山戟ベネトナシュ（ブレイヴ）
const BURST_SPIRIT = "BS43-071" // セット時完全耐性＋ライフ減少後バースト召喚スピリット（Q12436）
const BURST_SUMMON = "BSC15-010" // ブリガン・ゴレム（バーストで召喚）
const BURST_MAGIC = "SD06-016" // 絶甲氷盾（ライフ減少後バーストマジック）
const FLASH_MAGIC = "SD06-016" // フラッシュマジック
const HAND_IMMUNE_NX = "BS14-082" // 五角形の砦（handImmuneForPid）
const KOURIN_SP = "BS40-X01" // 煌臨持ちスピリット
const TEGAMOTO_SUMMON = "SD40-004" // 手元からフラッシュ召喚できるカード

// テスト専用カード（友希あいね・破壊時ドロー・コスト6非対象など。終了時に削除）
const TEST_AINE_6 = "TEST-2151-AINE6"
const TEST_AINE_4 = "TEST-2151-AINE4"
const TEST_OTHER_6 = "TEST-2151-OTHER6"
const TEST_ONDESTROY = "TEST-2151-ONDESTROY"
const TEST_HIGH_BP = "TEST-2151-HIGHBP"

const base = getCard(VANILLA)
CARD_DB.set(TEST_AINE_6, { ...base, cardId: TEST_AINE_6, name: "［テスト］友希あいね", cost: 6, effects: [] })
CARD_DB.set(TEST_AINE_4, { ...base, cardId: TEST_AINE_4, name: "［テスト2］友希あいね", cost: 4, effects: [] })
CARD_DB.set(TEST_OTHER_6, { ...base, cardId: TEST_OTHER_6, name: "［テスト］別名コスト6", cost: 6, effects: [] })
CARD_DB.set(TEST_ONDESTROY, {
    ...base,
    cardId: TEST_ONDESTROY,
    name: "破壊時ドローテスト",
    cost: 0,
    reduction: [],
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    effects: [{ id: "TEST-2151-ONDESTROY-e1", kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
})
CARD_DB.set(TEST_HIGH_BP, {
    ...base,
    cardId: TEST_HIGH_BP,
    name: "BP6000テスト",
    cost: 3,
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    effects: [],
})

const mk = (cardId: string, cores: number) => createInstance(cardId, 1, cores)

function setupAttack(interactive = false): GameState {
    const deck = Array(20).fill(VANILLA)
    const s = createGame("test-2151", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 20 }, p2: { [VANILLA]: 20 } })
    s.interactiveTargets = interactive
    s.turnPlayer = "p1"
    s.turn = 2
    s.phase = "attack"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = [...deck]
    s.players.p2.deck = [...deck]
    return s
}

function setupMain(interactive = false): GameState {
    const deck = Array(20).fill(VANILLA)
    const s = createGame("test-2151", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 20 }, p2: { [VANILLA]: 20 } })
    s.interactiveTargets = interactive
    s.turnPlayer = "p1"
    s.turn = 2
    s.phase = "main"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = [...deck]
    s.players.p2.deck = [...deck]
    return s
}

function answer(s: GameState, pid: "p1" | "p2", option?: string): void {
    assert(s.pendingChoice !== null, "選択待ちがある")
    const err = handleAction(s, pid, { type: "resolveChoice", ...(option !== undefined ? { option } : {}) })
    assert(err === null, `選択応答が通る（${s.pendingChoice?.prompt ?? "done"} / ${err}）`)
}

try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        const x04 = getCard(X04)
        const xa03 = getCard(XA03)
        const p19 = getCard(P19)
        assert(x04.effects.length === 2, "BSC35-X04のエントリ数は2")
        assert(xa03.effects.length === 3, "BSC35-XA03のエントリ数は3")
        assert(p19.effects.length === 3, "P19-13のエントリ数は3")
    }

    console.log("=== 1. F3435-22 / BSC35-X04-e1：CoZ12アタック時に相手デッキ上2枚オープン→スピリットがあれば回復 ===")
    {
        // (a) スピリットあり → 回復＋2枚デッキ下へ
        const s = setupAttack(false)
        const x04 = mk(X04, 1)
        s.players.p1.field.spirits.push(x04)
        s.players.p2.deck = [FLASH_MAGIC, VANILLA, FLASH_MAGIC, FLASH_MAGIC]
        act(s, "p1", { type: "attack", instanceId: x04.instanceId })
        assert(!x04.isRested, "オープンにスピリットカードがあるのでアタックしているスピリットが回復する")
        assert(s.players.p2.deck.length === 4, "オープンした2枚がデッキの下に戻る")
        assert(s.players.p2.deck[0] === FLASH_MAGIC && s.players.p2.deck[1] === FLASH_MAGIC, "上の2枚が下に回った")

        // (b) スピリットなし → 回復しない＋2枚デッキ下へ
        const s2 = setupAttack(false)
        const x04b = mk(X04, 1)
        s2.players.p1.field.spirits.push(x04b)
        s2.players.p2.deck = [FLASH_MAGIC, FLASH_MAGIC, VANILLA]
        act(s2, "p1", { type: "attack", instanceId: x04b.instanceId })
        assert(x04b.isRested, "オープンにスピリットカードが無ければ回復しない")
        assert(s2.players.p2.deck[0] === VANILLA, "スピリットが無くてもオープンした2枚はデッキ下に戻る")

        // (c) 任意（対話）で断った場合
        const s3 = setupAttack(true)
        const x04c = mk(X04, 1)
        s3.players.p1.field.spirits.push(x04c)
        s3.players.p2.deck = [VANILLA, VANILLA, FLASH_MAGIC]
        act(s3, "p1", { type: "attack", instanceId: x04c.instanceId })
        assert(s3.pendingChoice !== null && s3.pendingChoice.optional === true, "e1の発動確認が出る")
        answer(s3, "p1", undefined)
        assert(x04c.isRested, "断ったら回復しない")
        assert(s3.players.p2.deck[0] === VANILLA && s3.players.p2.deck[2] === FLASH_MAGIC, "断ったら相手デッキの順が変わらない")

        // (d) 非CoZ12スピリットのアタックでは発動しない
        const s4 = setupAttack(true)
        const x04d = mk(X04, 1)
        const nonCoz = mk(VANILLA, 1)
        s4.players.p1.field.spirits.push(x04d, nonCoz)
        act(s4, "p1", { type: "attack", instanceId: nonCoz.instanceId })
        assert(s4.pendingChoice === null, "非CoZ12スピリットのアタックではe1の確認が出ない")
        assert(nonCoz.isRested, "非CoZ12スピリットは回復しない")
    }

    console.log("=== 2. F3435-22 / BSC35-X04-e2：CoZ12アタック中はスピリットカードのバースト効果だけ発揮不可（Q12436） ===")
    {
        // (a) Lv2 CoZ12アタック → ライフ減少 → BS43-071（セット時完全耐性スピリットバースト）は発動できるが効果が出ずトラッシュへ
        const s = setupAttack(false)
        const x04 = mk(X04, 2) // Lv2
        s.players.p1.field.spirits.push(x04)
        s.players.p2.deck = [FLASH_MAGIC, FLASH_MAGIC, FLASH_MAGIC]
        placeBurst(s, "p2", BURST_SPIRIT)
        act(s, "p1", { type: "attack", instanceId: x04.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        assert(s.players.p2.burst === null, "バースト自体は発動してバーストエリアから離れる（Q12436）")
        assert(s.players.p2.field.spirits.length === 0, "スピリットカードのバースト効果は発揮せず召喚されない（セット時耐性も貫通）")
        assert(s.players.p2.trashCards.includes(BURST_SPIRIT), "効果を発揮せずトラッシュに置かれる")

        // (b) 同じ状況でマジックバースト（絶甲氷盾）は普通に発揮する
        const s2 = setupAttack(false)
        const x04b = mk(X04, 2)
        s2.players.p1.field.spirits.push(x04b)
        s2.players.p2.deck = [FLASH_MAGIC, FLASH_MAGIC, FLASH_MAGIC]
        placeBurst(s2, "p2", BURST_MAGIC)
        const lifeBefore = s2.players.p2.life
        act(s2, "p1", { type: "attack", instanceId: x04b.instanceId })
        act(s2, "p2", { type: "pass" })
        act(s2, "p1", { type: "pass" })
        act(s2, "p2", { type: "takeLife" })
        assert(s2.players.p2.burst === null, "マジックバーストが発動した")
        assert(s2.players.p2.life === lifeBefore, "絶甲氷盾のバースト効果（ボイドからライフ+1）が発揮した")

        // (c) Lv1ではスピリットバーストは止めない
        const s3 = setupAttack(false)
        const x04c = mk(X04, 1) // Lv1
        s3.players.p1.field.spirits.push(x04c)
        s3.players.p2.deck = [FLASH_MAGIC, FLASH_MAGIC, FLASH_MAGIC]
        placeBurst(s3, "p2", BURST_SPIRIT)
        act(s3, "p1", { type: "attack", instanceId: x04c.instanceId })
        act(s3, "p2", { type: "pass" })
        act(s3, "p1", { type: "pass" })
        act(s3, "p2", { type: "takeLife" })
        assert(s3.players.p2.field.spirits.some((sp) => sp.cardId === BURST_SPIRIT), "Lv1ではスピリットバーストが通常通り発揮して召喚される")

        // (d) 非CoZ12スピリットのアタック中は止めない
        const s4 = setupAttack(false)
        const x04d = mk(X04, 2)
        const nonCoz = mk(VANILLA, 1)
        s4.players.p1.field.spirits.push(x04d, nonCoz)
        placeBurst(s4, "p2", BURST_SPIRIT)
        act(s4, "p1", { type: "attack", instanceId: nonCoz.instanceId })
        act(s4, "p2", { type: "pass" })
        act(s4, "p1", { type: "pass" })
        act(s4, "p2", { type: "takeLife" })
        assert(s4.players.p2.field.spirits.some((sp) => sp.cardId === BURST_SPIRIT), "非CoZ12スピリットのアタック中はスピリットバーストが発揮する")
    }

    console.log("=== 3. F3435-23 / BSC35-XA03-e1：コスト6の「友希あいね」/「湊 みお」はブロックされない ===")
    {
        const tryBlock = (attackerCardId: string): string | null => {
            const s = setupAttack(false)
            const mio = mk(XA03, 1)
            const attacker = attackerCardId === XA03 ? mio : mk(attackerCardId, 1)
            const blocker = mk(VANILLA, 1)
            if (attacker === mio) s.players.p1.field.spirits.push(mio)
            else s.players.p1.field.spirits.push(mio, attacker)
            s.players.p2.field.spirits.push(blocker)
            act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
            act(s, "p2", { type: "pass" })
            act(s, "p1", { type: "pass" })
            return handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
        }
        assert(tryBlock(XA03) !== null, "コスト6の「湊 みお」はブロックされない")
        assert(tryBlock(TEST_AINE_6) !== null, "コスト6の「友希あいね」はブロックされない")
        assert(tryBlock(TEST_AINE_4) === null, "コスト4の「友希あいね」はブロックできる（コスト条件）")
        assert(tryBlock(TEST_OTHER_6) === null, "コスト6でも別名スピリットはブロックできる（名称条件）")
    }

    console.log("=== 4. F3435-23 / BSC35-XA03-e2a：アタック中の手札/手元ロックと手札耐性（Q12441） ===")
    {
        const s = setupAttack(false)
        const mio = mk(XA03, 2) // Lv2
        const oppSp = mk(VANILLA, 3)
        s.players.p1.field.spirits.push(mio)
        s.players.p2.field.spirits.push(oppSp)
        s.players.p2.hand.push(FLASH_MAGIC, KOURIN_SP)
        s.players.p2.tegamoto.push(FLASH_MAGIC, TEGAMOTO_SUMMON, KOURIN_SP)
        s.players.p2.tegamotoFaceDown.push(FLASH_MAGIC, TEGAMOTO_SUMMON)

        act(s, "p1", { type: "attack", instanceId: mio.instanceId })
        // アタック中（フラッシュタイミング：p2優先）
        assert(tegamotoCardsBanned(s, "p2") !== null, "Lv2アタック中は相手の手元カード使用が封じられる")
        assert(tegamotoEffectsBanned(s, "p2") === null, "常在の手元効果（tegamotoEffectsBanned）までは止めない")

        // 手札マジック使用不可
        const handCastErr = handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
        assert(handCastErr !== null, `手札のマジックを使用できない（${handCastErr}）`)
        // 手元マジック使用不可
        const tegaCastErr = handleAction(s, "p2", { type: "castMagic", handIndex: 0, fromTegamoto: true })
        assert(tegaCastErr !== null, `手元のマジックを使用できない（${tegaCastErr}）`)
        // 裏向き手元マジック使用不可
        const tegaFdCastErr = handleAction(s, "p2", { type: "castMagic", handIndex: 0, fromTegamotoFaceDown: true })
        assert(tegaFdCastErr !== null, `裏向き手元のマジックを使用できない（${tegaFdCastErr}）`)
        // 手元召喚不可（RuleValidator 入口）
        const tegaSummonErr = handleAction(s, "p2", { type: "summon", handIndex: 1, cores: 1, fromTegamoto: true })
        assert(tegaSummonErr !== null, `手元からの召喚が拒否される（${tegaSummonErr}）`)
        // 裏向き手元召喚不可（RuleValidator 入口）
        const tegaFdSummonErr = handleAction(s, "p2", { type: "summon", handIndex: 1, cores: 1, fromTegamotoFaceDown: true })
        assert(tegaFdSummonErr !== null, `裏向き手元からの召喚が拒否される（${tegaFdSummonErr}）`)
        // 手元からの《煌臨》不可
        const tegaKourinErr = handleAction(s, "p2", { type: "kourin", handIndex: 2, targetInstanceId: oppSp.instanceId, fromTegamoto: true })
        assert(tegaKourinErr !== null, `手元からの《煌臨》が拒否される（${tegaKourinErr}）`)
        // shared UI（手元／裏向き手元ボタン）もすべて使用不可（denial付き）
        for (let i = 0; i < s.players.p2.tegamoto.length; i++) {
            const opts = tegamotoUsageOptions(s, "p2", i)
            assert(opts.every((o) => !o.usable && !o.usableField && o.denial !== null), `画面側の手元使用ボタンがすべて使用不可（index=${i}）`)
        }
        for (let i = 0; i < s.players.p2.tegamotoFaceDown.length; i++) {
            const opts = tegamotoFaceDownUsageOptions(s, "p2", i)
            assert(opts.every((o) => !o.usable && !o.usableField && o.denial !== null), `画面側の裏向き手元使用ボタンがすべて使用不可（index=${i}）`)
        }

        // Q12441：相手の手札が効果を受けない（五角形の砦）なら、手札は使用でき、手元は使用できない
        s.players.p2.field.nexuses.push(mk(HAND_IMMUNE_NX, 1))
        refreshLevelAsOverrides(s)
        assert(tegamotoCardsBanned(s, "p2", FLASH_MAGIC) !== null, "Q12441：手札耐性があっても手元は封じられたまま")
        for (let i = 0; i < s.players.p2.tegamoto.length; i++) {
            const opts = tegamotoUsageOptions(s, "p2", i)
            assert(opts.every((o) => !o.usable && !o.usableField && o.denial !== null), `Q12441：手札耐性があっても手元使用ボタンはすべて使用不可（index=${i}）`)
        }
        const tegaStillBlocked = handleAction(s, "p2", { type: "castMagic", handIndex: 0, fromTegamoto: true })
        assert(tegaStillBlocked !== null, "Q12441：手札耐性があっても手元マジックは使えない")
        const handAllowed = handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
        assert(handAllowed === null, `Q12441：手札耐性があれば手札マジックは使用できる（${handAllowed}）`)

        // バトル終了後は手元も解除
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        assert(tegamotoCardsBanned(s, "p2") === null, "バトル終了後は手元ロックが解除される")

        // Lv1アタックでは手元ロックしない
        const s2 = setupAttack(false)
        const mioLv1 = mk(XA03, 1)
        s2.players.p1.field.spirits.push(mioLv1)
        act(s2, "p1", { type: "attack", instanceId: mioLv1.instanceId })
        assert(tegamotoCardsBanned(s2, "p2") === null, "Lv1では手札/手元ロックが発揮しない")
    }

    console.log("=== 5. F3435-23 / BSC35-XA03-e2b：「友希あいね」がいるときだけライフ1個をリザーブへ ===")
    {
        // (a) Lv2＋「友希あいね」あり → ライフ-1
        const s = setupAttack(false)
        const mio = mk(XA03, 2)
        const aine = mk(TEST_AINE_6, 1)
        s.players.p1.field.spirits.push(mio, aine)
        const lifeBefore = s.players.p2.life
        const resBefore = s.players.p2.reserve
        act(s, "p1", { type: "attack", instanceId: mio.instanceId })
        assert(s.players.p2.life === lifeBefore - 1, "「友希あいね」がいればライフ1個を奪う")
        assert(s.players.p2.reserve === resBefore + 1, "奪ったライフはリザーブに置かれる")

        // (b) Lv2＋「友希あいね」なし → ライフ減らない
        const s2 = setupAttack(false)
        const mio2 = mk(XA03, 2)
        s2.players.p1.field.spirits.push(mio2)
        const lifeBefore2 = s2.players.p2.life
        act(s2, "p1", { type: "attack", instanceId: mio2.instanceId })
        assert(s2.players.p2.life === lifeBefore2, "「友希あいね」がいなければライフを減らさない")

        // (c) Lv1＋「友希あいね」あり → Lv不足で発揮しない
        const s3 = setupAttack(false)
        const mio3 = mk(XA03, 1)
        const aine3 = mk(TEST_AINE_6, 1)
        s3.players.p1.field.spirits.push(mio3, aine3)
        const lifeBefore3 = s3.players.p2.life
        act(s3, "p1", { type: "attack", instanceId: mio3.instanceId })
        assert(s3.players.p2.life === lifeBefore3, "Lv1では「友希あいね」がいてもライフを減らさない")
    }

    console.log("=== 6. F3435-26 / P19-13-e1：デッキからオープンされたとき手札に加えられる（任意） ===")
    {
        // (a) 承諾で手札へ
        const s = setupMain(false)
        s.players.p1.deck = [P19, VANILLA]
        resolveAction(s, "p1", null, {
            type: "sequence",
            keepScope: true,
            actions: [
                { type: "revealOpen", count: 2 },
                { type: "moveCards", from: "revealed", count: "all", dest: "deckBottom" },
            ],
        })
        assert(s.players.p1.hand.includes(P19), "オープンされたユナイトカウンターが手札に加わる")

        // (b) 対話で断ると手札に加えない
        const s2 = setupMain(true)
        s2.players.p1.deck = [P19, VANILLA]
        resolveAction(s2, "p1", null, {
            type: "sequence",
            keepScope: true,
            actions: [
                { type: "revealOpen", count: 2 },
                { type: "moveCards", from: "revealed", count: "all", dest: "deckBottom" },
            ],
        })
        assert(s2.pendingChoice !== null, "オープン時の手札加入確認が出る")
        answer(s2, "p1", "手札に加えない")
        // 残り2枚のデッキ下への戻す順番選択（orderPick）を完了させる
        if (s2.pendingChoice?.orderPick) {
            const err = handleAction(s2, "p1", { type: "resolveChoice", order: s2.pendingChoice.orderPick.keys })
            assert(err === null, `デッキ下への順番選択が通る（${err}）`)
        }
        assert(s2.pendingChoice === null, "選択待ちが残らない")
        assert(!s2.players.p1.hand.includes(P19), "断れば手札に加わらずデッキ下へ戻る")
        assert(s2.players.p1.deck.includes(P19), "断ったユナイトカウンターはデッキに戻っている")
    }

    console.log("=== 7. F3435-26 / P19-13-e2：0コスト・軽減0・無償召喚で割り込み（Q26748〜Q26750） ===")
    {
        // (a) 印刷コスト0の通常召喚（破壊時効果も発揮させない＋1コスト払って手札に戻る）
        const s = setupMain(false)
        s.players.p1.hand.push(TEST_ONDESTROY)
        s.players.p2.hand.push(P19)
        const p1HandBefore = s.players.p1.hand.length
        const p2ResBefore = s.players.p2.reserve
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.players.p1.field.spirits.length === 0, "0コスト通常召喚に対してP19-13が割り込み破壊する")
        assert(s.players.p1.hand.length === p1HandBefore - 1, "破壊した対象の破壊時ドローは発揮させない（suppressOwnEffects）")
        assert(s.players.p2.hand.includes(P19), "1コスト支払って手札に戻る")
        assert(s.players.p2.reserve === p2ResBefore - 1, "戻すための1コストを支払った")

        // (b) 軽減で0になった通常召喚（赤コスト1・赤軽減1を赤シンボル1の場で召喚）
        const s2 = setupMain(false)
        s2.players.p1.field.spirits.push(mk(VANILLA, 1))
        s2.players.p1.hand.push(VANILLA)
        s2.players.p2.hand.push(P19)
        act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s2.players.p1.field.spirits.length === 0, "軽減0の通常召喚でもP19-13が割り込みBP合計5000まで破壊する")

        // (c) 効果の無償召喚：召喚時効果より先に解決し、破壊されたら召喚時ドローは発揮しない（Q26750）
        const s3 = setupMain(false)
        s3.players.p1.hand.push(DRAW_SPIRIT)
        s3.players.p2.hand.push(P19)
        const handBefore = s3.players.p1.hand.length
        resolveAction(s3, "p1", null, { type: "summon", from: "hand" })
        assert(s3.players.p1.field.spirits.length === 0, "無償召喚されたスケル・バイパーが破壊された")
        assert(s3.players.p1.hand.length === handBefore - 1, "破壊されたので召喚時1ドローは発揮しない（Q26750）")

        // (d) 戻すのを断ったらトラッシュへ（対話）
        const s4 = setupMain(true)
        s4.players.p1.hand.push(COST0)
        s4.players.p2.hand.push(P19)
        act(s4, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s4.pendingChoice?.zeroCounter?.stage === "present", "対話でP19-13の使用確認が出る")
        answer(s4, "p2", "ユナイトカウンターを使用する")
        if (s4.pendingChoice && s4.pendingChoice.kind === "target") {
            const targetId = s4.players.p1.field.spirits[0]!.instanceId
            const err = handleAction(s4, "p2", { type: "resolveChoice", instanceId: targetId })
            assert(err === null, `破壊対象を選べる（${err}）`)
        }
        if (s4.pendingChoice?.kind === "target" && s4.pendingChoice.optional) {
            answer(s4, "p2", undefined)
        }
        assert(s4.pendingChoice !== null, "1コストで手札に戻すかの確認が出る")
        answer(s4, "p2", undefined)
        assert(s4.pendingChoice === null, "選択待ちが残らない")
        assert(s4.players.p1.field.spirits.length === 0, "破壊は解決している")
        assert(s4.players.p2.trashCards.includes(P19) && !s4.players.p2.hand.includes(P19), "戻すのを断ったらトラッシュへ行く")
    }

    console.log("=== 8. F3435-26 / P19-13-e2 不合格条件：1コスト以上支払い／ブレイヴ／バースト／効果解決中割り込み不可（Q26752） ===")
    {
        // (a) 1コスト以上支払った通常召喚 → 反応しない
        const s1 = setupMain(true)
        s1.players.p1.hand.push(VANILLA) // 赤軽減1だが場にシンボルなし→1コスト支払い
        s1.players.p2.hand.push(P19)
        act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s1.pendingChoice === null, "1コスト支払った通常召喚にはP19-13は反応しない")
        assert(s1.players.p1.field.spirits.length === 1, "召喚されたスピリットが場に残る")

        // (b) ブレイヴの無償召喚 → 反応しない
        const s2 = setupMain(true)
        s2.players.p1.field.spirits.push(mk(VANILLA, 1))
        s2.players.p1.hand.push(BRAVE)
        s2.players.p2.hand.push(P19)
        resolveAction(s2, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free", pick: { cardType: "brave" } })
        for (let i = 0; i < 5 && s2.pendingChoice && s2.pendingChoice.pid === "p1"; i++) {
            const pc = s2.pendingChoice
            if (pc.kind === "option" && pc.effectCostPay) {
                assert(handleAction(s2, "p1", { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay.suggestByOption?.[0] ?? [] }) === null, "コア配置応答")
            } else if (pc.kind === "target" && pc.optional) {
                answer(s2, "p1", undefined)
            } else if (pc.kind === "option") {
                answer(s2, "p1", pc.options![0]!)
            }
        }
        assert(s2.pendingChoice === null, "ブレイヴの無償召喚にはP19-13は反応しない")

        // (c) バースト効果によるスピリット召喚 → 反応しない
        const s3 = setupAttack(true)
        s3.players.p2.field.spirits.push(mk(VANILLA, 1))
        s3.players.p1.hand.push(P19)
        placeBurst(s3, "p2", BURST_SUMMON)
        activateBurstCard(s3, "p2", BURST_SUMMON, "set", true)
        for (let i = 0; i < 5 && s3.pendingChoice && s3.pendingChoice.pid === "p2"; i++) {
            const pc = s3.pendingChoice
            if (pc.kind === "option" && pc.effectCostPay) {
                assert(handleAction(s3, "p2", { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay.suggestByOption?.[0] ?? [] }) === null, "バースト召喚コア配置")
            } else if (pc.kind === "option") {
                answer(s3, "p2", pc.options![0]!)
            }
        }
        assert(s3.pendingChoice === null, "バースト効果での召喚にはP19-13は反応しない")

        // (d) 効果解決中には割り込まず、効果の終了後に割り込む（Q26752）
        const s4 = setupMain(true)
        s4.players.p1.hand.push(COST0)
        s4.players.p2.hand.push(P19)
        const handAfterSummonBeforeDraw = s4.players.p1.hand.length - 1
        resolveAction(s4, "p1", null, {
            type: "sequence",
            actions: [
                { type: "summon", from: "hand" },
                { type: "draw", count: 2 },
            ],
        })
        for (let i = 0; i < 5 && s4.pendingChoice && s4.pendingChoice.pid === "p1"; i++) {
            const pc = s4.pendingChoice
            if (pc.kind === "option" && pc.effectCostPay) {
                assert(handleAction(s4, "p1", { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay.suggestByOption?.[0] ?? [] }) === null, "効果召喚コア配置")
            } else if (pc.kind === "option") {
                answer(s4, "p1", pc.options![0]!)
            }
        }
        assert(s4.players.p1.hand.length === handAfterSummonBeforeDraw + 2, "Q26752：効果の解決中（draw 2の前）には割り込まず、draw 2が完了してから割り込む")
        assert(s4.pendingChoice?.zeroCounter?.stage === "present", "効果の解決後にP19-13の提示確認が出る")
    }

    console.log("=== 9. F3435-26 / P19-13-e2 2枚同時使用：1枚目で召喚スピリット破壊→2枚目は手札に戻る（Q26751） ===")
    {
        const s = setupMain(true)
        s.players.p1.hand.push(COST0)
        s.players.p1.field.spirits.push(mk(VANILLA, 1)) // 別スピリットも並べておく（2枚目に対象があっても条件失効することを確認）
        s.players.p2.hand.push(P19, P19)
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        const summonedId = s.players.p1.field.spirits.find((sp) => sp.cardId === COST0)!.instanceId
        assert(s.pendingChoice?.zeroCounter?.stage === "present", "1枚目の提示確認")
        answer(s, "p2", "ユナイトカウンターを使用する")
        assert(s.pendingChoice?.zeroCounter?.stage === "addMore", "2枚目の追加提示確認")
        answer(s, "p2", "ユナイトカウンターを使用する")
        // 1枚目の破壊対象選択：召喚されたスピリット（COST0）だけ選んで終了する
        assert(s.pendingChoice?.kind === "target", "1枚目の破壊対象選択")
        assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: summonedId }) === null, "召喚されたスピリットを破壊対象に選ぶ")
        // BP残り3000でVANILLAも選べるので、ここで打ち切る
        if (s.pendingChoice?.kind === "target" && s.pendingChoice.optional) {
            answer(s, "p2", undefined)
        }
        // 1枚目の手札戻し確認を断る（トラッシュへ）
        assert(s.pendingChoice !== null, "1枚目の手札戻し確認")
        answer(s, "p2", undefined)
        assert(s.pendingChoice === null, "2枚目は条件を満たせなくなり確認なしで手札に戻る")
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === summonedId), "召喚されたスピリットは1枚目で破壊された")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "別スピリットは2枚目が不発になったので場に残る（Q26751）")
        assert(s.players.p2.hand.filter((id) => id === P19).length === 1, "2枚目のP19-13は手札に戻った")
        assert(s.players.p2.trashCards.filter((id) => id === P19).length === 1, "1枚目のP19-13はトラッシュに置かれた")
    }

    console.log("=== 10. P19-13-e3 フラッシュ：BP5000以下の相手スピリット1体をデッキ下へ ===")
    {
        // (a) BP5000以下は戻せる
        const s = setupAttack(false)
        const low = mk(VANILLA, 1) // BP1000
        const high = mk(TEST_HIGH_BP, 1) // BP6000
        s.players.p2.field.spirits.push(low, high)
        resolveMagic(s, "p1", P19, "flash", low.instanceId)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === low.instanceId), "BP5000以下をデッキ下に戻した")
        assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "デッキの一番下に戻っている")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === high.instanceId), "BP6000は戻らない")

        // (b) BP6000しかいない場では戻らない
        const s2 = setupAttack(false)
        const highOnly = mk(TEST_HIGH_BP, 1)
        s2.players.p2.field.spirits.push(highOnly)
        resolveMagic(s2, "p1", P19, "flash")
        assert(s2.players.p2.field.spirits.length === 1, "条件に合わないBP6000しか無い場では戻らない")
    }

    console.log("すべてのチェックに合格しました 🎉（part2151）")
} finally {
    CARD_DB.delete(TEST_AINE_6)
    CARD_DB.delete(TEST_AINE_4)
    CARD_DB.delete(TEST_OTHER_6)
    CARD_DB.delete(TEST_ONDESTROY)
    CARD_DB.delete(TEST_HIGH_BP)
}
