// smoke パート1924（BS43 u04 白15枚：既存部品での全エントリ発火と条件不成立。#1996）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    effectiveCost,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countSymbols } from "../../shared/rules/symbols"


const C034 = "BS43-034" // 機械戦隊ボブリンクス
const C035 = "BS43-035" // マダラスカ
const C037 = "BS43-037" // 偽りの銃姫グートルーネ
const C038 = "BS43-038" // 機械戦隊シールドコング
const C040 = "BS43-040" // シールドマジロ
const C042 = "BS43-042" // 秩序軍撃墜王ソレイユ・ルヴァン
const C043 = "BS43-043" // 勇輝歩兵
const C044 = "BS43-044" // 偽りの指令官グンター
const C045 = "BS43-045" // 機械戦隊マンモガイザー
const C046 = "BS43-046" // 偽りの槍皇機バーサル・ハーゲン
const C047 = "BS43-047" // 勇輝猟兵
const C084 = "BS43-084" // 凍れる火山
const RV018 = "BS43-RV018" // デュラクダール
const RV019 = "BS43-RV019" // 獣機合神セイ・ドリガン
const RV020 = "BS43-RV020" // 要塞騎神オーディーンType-X

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const KYOSHIN_KOURIN = "BS41-RV002" // 激神皇カタストロフドラゴン（虚神・コスト10・煌臨：コスト6以上＆Lv3以上）
const MAGIC = "BS01-144" // サイレントウォール（白・コスト4・マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: Record<string, string> = {
        [C034]: "機械戦隊ボブリンクス", [C035]: "マダラスカ", [C037]: "偽りの銃姫グートルーネ",
        [C038]: "機械戦隊シールドコング", [C040]: "シールドマジロ", [C042]: "秩序軍撃墜王ソレイユ・ルヴァン",
        [C043]: "勇輝歩兵", [C044]: "偽りの指令官グンター", [C045]: "機械戦隊マンモガイザー",
        [C046]: "偽りの槍皇機バーサル・ハーゲン", [C047]: "勇輝猟兵", [C084]: "凍れる火山",
        [RV018]: "デュラクダール", [RV019]: "獣機合神セイ・ドリガン", [RV020]: "要塞騎神オーディーンType-X",
    }
    for (const [id, name] of Object.entries(names)) assert(getCard(id).name === name, id)
    assert(getCard(KYOSHIN_KOURIN).family.includes("虚神") && getCard(KYOSHIN_KOURIN).cost === 10, "虚神煌臨持ち")
    assert(getCard(C034).family.includes("機獣") && getCard(C037).family.includes("神将"), "系統確認")
    assert(getCard(C045).cost === 6 && getCard(C045).family.includes("武装"), "C045は武装コスト6")
}

function game(seed: string, phase: "main" | "attack" = "main", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].tegamoto = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, origins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins && origins.length > 0) inst.kourinOrigins = [...origins]
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function answerChoices(s: GameState, prefer?: string): void {
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const pick = (prefer && pc.options?.find((o) => o.includes(prefer)))
                ?? pc.options?.find((o) => o.includes("発動") || o === "yes" || o.includes("する"))
            handleAction(s, pc.pid, { type: "resolveChoice", option: pick ?? pc.options![0]! })
        } else if (pc.kind === "target") {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! })
        } else if (pc.kind === "card") {
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: 0 })
        } else break
    }
}

console.log("=== 1. BS43-034 機械戦隊ボブリンクス（アクセルバウンス・相手手札増加で破棄重複なし） ===")
{
    const s = game("034-accel")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C034]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-034-e1" }) === null, "034-e1アクセル")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.includes(VANILLA), "034-e1: 相手スピリット1体を手札へ")
    assert(s.players.p1.tegamoto.includes(C034), "034-e1: 発揮後に手元へ")

    const s2 = game("034-handadded")
    put(s2, "p1", C034, 1)
    put(s2, "p1", C034, 1) // 2体いても重複しない
    const oppSrc = put(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    s2.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    resolveAction(s2, "p2", oppSrc, { type: "draw", count: 3 }, undefined, ["red"], "magic")
    assert(s2.players.p2.hand.length === 5, "034-e2: 相手ターンに3枚引いたら3枚破棄（2体でも重複しない Q6928/Q6930）")

    const s3 = game("034-handadded-ownturn")
    put(s3, "p1", C034, 1)
    const oppSrc3 = put(s3, "p2", VANILLA, 1)
    s3.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    resolveAction(s3, "p2", oppSrc3, { type: "draw", count: 3 }, undefined, ["red"], "magic")
    assert(s3.players.p2.hand.length === 6, "034-e2(動かない): 自分のターンでは破棄させない")
}

console.log("=== 2. BS43-035 マダラスカ（自分のアクセル後に全スピリットBP+5000） ===")
{
    const s = game("035")
    const me = put(s, "p1", C035, 1)
    const ally = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    const bpBefore = effectiveBp(s, "p1", ally)
    s.players.p1.hand = [C034]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-034-e1" }) === null, "アクセル使用")
    assert(effectiveBp(s, "p1", ally) === bpBefore + 5000, "035-e1: アクセル発揮後に自分のスピリットすべてBP+5000")
    assert(effectiveBp(s, "p1", me) > 0, "035本体")
}

console.log("=== 3. BS43-037 偽りの銃姫グートルーネ（紫扱い・メインステップ虚神コスト5扱い） ===")
{
    const s = game("037")
    put(s, "p1", C037, 1)
    assert(countSymbols(s.players.p1, ["purple"]) === 1 && countSymbols(s.players.p1, ["white"]) === 1, "037-e1: 色とシンボルは紫としても扱う")
    assert(effectiveCost(s, "p1", getCard(KYOSHIN_KOURIN)) === 5, "037-e2: メインステップで手札の虚神をコスト5として扱う")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p1", getCard(KYOSHIN_KOURIN)) === 10, "037-e2(動かない): アタックステップでは置換しない")
}

console.log("=== 4. BS43-038 機械戦隊シールドコング（アクセルバトル終了・Lv2機獣に重装甲紫/白） ===")
{
    const s = game("038-accel", "attack")
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C038]
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-038-e1" }) === null, "038-e1アクセル")
    assert(s.players.p1.tegamoto.includes(C038), "038-e1: 発揮後に手元へ")
    assert(s.players.p2.life === 5, "038-e1: バトル解決を飛ばして終了しライフは減らない（Q6942）")

    const s2 = game("038-grant")
    put(s2, "p1", C038, 3) // Lv2
    const kijyu = put(s2, "p1", C034, 1) // 機獣
    const opp = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ボブリンクス" } }, undefined, ["purple"], "spirit")
    assert(s2.players.p1.field.spirits.includes(kijyu), "038-e2: Lv2で機獣すべてに重装甲紫/白")

    const s3 = game("038-grant-lv1")
    put(s3, "p1", C038, 1) // Lv1
    const kijyu3 = put(s3, "p1", C034, 1)
    const opp3 = put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp3, { type: "destroy", count: 1, filter: { nameContains: "ボブリンクス" } }, undefined, ["purple"], "spirit")
    assert(!s3.players.p1.field.spirits.includes(kijyu3), "038-e2(動かない): Lv1では付与されない")
}

console.log("=== 5. BS43-040 シールドマジロ（重装甲赤/紫・疲労ブロック・Lv3武装/機獣数BP+） ===")
{
    const s = game("040-armor")
    const me = put(s, "p1", C040, 1)
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.includes(me), "040-e1: 相手の赤の効果を受けない")
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["green"], "spirit")
    assert(!s.players.p1.field.spirits.includes(me), "040-e1(動かない): 緑の効果は受ける")

    const s2 = game("040-block", "attack")
    const blocker = put(s2, "p1", C040, 1)
    blocker.isRested = true
    const atk = put(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    assert(handleAction(s2, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手アタック")
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "040-e2: 疲労状態でブロックできる")

    const s3 = game("040-aura")
    const me3 = put(s3, "p1", C040, 4) // Lv3・自身も機獣
    const base = effectiveBp(s3, "p1", me3)
    put(s3, "p1", C034, 1) // 機獣
    put(s3, "p1", C043, 1) // 武装
    put(s3, "p1", VANILLA, 1) // 対象外
    assert(effectiveBp(s3, "p1", me3) === base + 6000, "040-e3: Lv3で武装/機獣1体につきBP+3000")
}

console.log("=== 6. BS43-042 秩序軍撃墜王ソレイユ・ルヴァン（煌臨武装コスト6以上・非煌臨中アタック不可/耐性・煌臨中デッキ上/下） ===")
{
    const s = game("042-kourin", "attack")
    const host = put(s, "p1", C045, 1) // 武装コスト6
    const dummy = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C042]
    handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "042-e1: 武装＆コスト6以上に煌臨")

    const s2 = game("042-nokourin", "attack")
    const me = put(s2, "p1", C042, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me.instanceId }) !== null, "042-e2: 煌臨中でなければアタックできない")
    const opp = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s2.players.p1.field.spirits.includes(me), "042-e3: 煌臨中でなければ相手スピリットの効果を受けない")
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(!s2.players.p1.field.spirits.includes(me), "042-e3(動かない): マジックの効果は受ける")

    const s3 = game("042-attack", "attack", true)
    const atk = put(s3, "p1", C042, 1, [C045]) // 煌臨中
    const opp3 = put(s3, "p2", VANILLA, 1)
    const deckBefore = s3.players.p2.deck.length
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "042アタック")
    answerChoices(s3, "下")
    assert(!s3.players.p2.field.spirits.includes(opp3) && s3.players.p2.deck.length === deckBefore + 1, "042-e5: 煌臨中アタック時に相手1体をデッキの下へ")
    assert(s3.timedEffects.some((r) => JSON.stringify(r.content).includes("unblockable")), "042-e5: このターンの間ブロックされない")
}

console.log("=== 7. BS43-043 勇輝歩兵（誕晶神/輝属/武装に重装甲紫） ===")
{
    const s = game("043")
    put(s, "p1", C043, 1)
    const ally = put(s, "p1", C047, 1) // 輝属/武装
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { family: "輝属" } }, undefined, ["purple"], "spirit")
    assert(s.players.p1.field.spirits.includes(ally), "043-e1: 対象系統すべてに重装甲紫")
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { family: "輝属" } }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.includes(ally), "043-e1(動かない): 赤の効果は受ける")
}

console.log("=== 8. BS43-044 偽りの指令官グンター（虚神/神将召喚・煌臨時にコスト以下バウンス+連鎖紫ドロー） ===")
{
    const s = game("044-summon")
    put(s, "p1", C044, 1)
    const oppLow = put(s, "p2", C037, 1) // コスト3
    const oppHigh = put(s, "p2", "BS43-027", 1) // コスト4
    s.players.p1.hand = [C037] // 神将コスト3・紫シンボル扱い
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "神将召喚")
    assert(!s.players.p2.field.spirits.includes(oppLow), "044-e1: そのスピリットのコスト以下の相手1体を手札へ")
    assert(s.players.p2.field.spirits.includes(oppHigh), "044-e1: コストより高い相手は残る")
    assert(s.players.p1.hand.length === 1, "044-e1連鎖: 紫シンボルで1ドロー")


    // 自分自身の召喚では出ない（Q6745 と同じ）
    const sSelf = game("044-self")
    const oppSelf = put(sSelf, "p2", VANILLA, 1)
    sSelf.players.p1.hand = [C044]
    assert(handleAction(sSelf, "p1", { type: "summon", handIndex: 0 }) === null, "044 を召喚")
    assert(sSelf.players.p2.field.spirits.includes(oppSelf), "044-e1: 自分自身の召喚では戻さない")

    const s2 = game("044-kourin", "attack")
    put(s2, "p1", C044, 1)
    put(s2, "p1", C037, 1) // 紫シンボル
    const host = put(s2, "p1", C045, 5) // コスト6 Lv3
    put(s2, "p2", VANILLA, 1)
    const opp2 = put(s2, "p2", VANILLA, 1)
    const dummy = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [KYOSHIN_KOURIN]
    handleAction(s2, "p1", { type: "attack", instanceId: dummy.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "虚神煌臨")
    assert(!s2.players.p2.field.spirits.includes(opp2), "044-e2: 虚神が煌臨したとき相手1体を手札へ")
    assert(s2.players.p1.hand.length >= 1, "044-e2連鎖: 紫シンボルで1ドロー")

    const s3 = game("044-none")
    put(s3, "p1", C044, 1)
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [VANILLA] // 地竜
    handleAction(s3, "p1", { type: "summon", handIndex: 0 })
    assert(s3.players.p2.field.spirits.includes(opp3), "044-e1(動かない): 対象系統でなければ戻さない")
}

console.log("=== 9. BS43-045 機械戦隊マンモガイザー（召喚時オープン機獣無償召喚・Lv2アタック時バースト破棄） ===")
{
    const s = game("045-summon")
    s.players.p1.deck[0] = C034 // 機獣
    s.players.p1.deck[1] = VANILLA
    s.players.p1.deck[2] = MAGIC
    s.players.p1.hand = [C045]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "045召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C034), "045-e1: オープンした機獣1枚を無償召喚")
    assert(s.players.p1.trashCards.includes(VANILLA) && s.players.p1.trashCards.includes(MAGIC), "045-e1: 残りは破棄")

    const s2 = game("045-attack", "attack")
    const atk = put(s2, "p1", C045, 2) // Lv2
    placeBurst(s2, "p2", VANILLA)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "045アタック")
    assert(s2.players.p2.burst === null || s2.players.p2.burst === undefined, "045-e2: 相手のバースト1つを破棄")
    assert(atk.cores === 4, "045-e2: 破棄したとき自身にコア2個")

    const s3 = game("045-attack-noburst", "attack")
    const atk3 = put(s3, "p1", C045, 2)
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    assert(atk3.cores === 2, "045-e2(動かない): バーストが無ければコアは増えない")
}

console.log("=== 10. BS43-046 偽りの槍皇機バーサル・ハーゲン（アクセル2体バウンス・アタック時バウンス+コア+連鎖紫コアシュート） ===")
{
    const s = game("046-accel")
    const o1 = put(s, "p2", VANILLA, 1)
    const o2 = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C046]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-046-e1" }) === null, "046-e1アクセル")
    assert(!s.players.p2.field.spirits.includes(o1) && !s.players.p2.field.spirits.includes(o2), "046-e1: 相手スピリット2体を手札へ")
    assert(s.players.p1.tegamoto.includes(C046), "046-e1: 発揮後に手元へ")

    const s2 = game("046-attack", "attack")
    const atk = put(s2, "p1", C046, 1)
    put(s2, "p1", C037, 1) // 紫シンボル
    const oppBounce = put(s2, "p2", VANILLA, 1)
    const oppCore = put(s2, "p2", "BS43-027", 3)
    const oppReserveBefore = s2.players.p2.reserve
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "046アタック")
    assert(s2.players.p2.field.spirits.length === 1, "046-e2: 相手1体を手札へ")
    assert(atk.cores === 2, "046-e2: 自身にコア1個")
    assert(s2.players.p2.reserve === oppReserveBefore + 1 || oppCore.cores === 2, "046-e2連鎖: 紫シンボルで相手スピリットのコア1個をリザーブへ")
    assert(oppBounce !== undefined, "046相手")
}

console.log("=== 11. BS43-047 勇輝猟兵（誕晶神/輝属がいればコスト4・疲労ブロック・重装甲） ===")
{
    const s = game("047-cost")
    assert(effectiveCost(s, "p1", getCard(C047)) === 7, "047-e1(動かない): 対象系統がいなければ置換しない")
    put(s, "p1", C043, 1) // 輝属
    assert(effectiveCost(s, "p1", getCard(C047)) === 3, "047-e1: 輝属がいればコスト4扱い（白シンボル1軽減で実効3）")

    const s2 = game("047-block", "attack")
    const blocker = put(s2, "p1", C047, 1)
    blocker.isRested = true
    const atk = put(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    handleAction(s2, "p2", { type: "attack", instanceId: atk.instanceId })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "047-e2: 疲労状態でブロックできる")

    const s3 = game("047-armor")
    const me = put(s3, "p1", C047, 2) // Lv2
    const opp = put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp, { type: "destroy", count: 1 }, undefined, ["blue"], "spirit")
    assert(s3.players.p1.field.spirits.includes(me), "047-e3: Lv2で相手の青の効果を受けない")
    me.cores = 1
    refreshLevelAsOverrides(s3)
    resolveAction(s3, "p2", opp, { type: "destroy", count: 1 }, undefined, ["blue"], "spirit")
    assert(!s3.players.p1.field.spirits.includes(me), "047-e3(動かない): Lv1では受ける")
}

console.log("=== 12. BS43-084 凍れる火山（相手手札増加で破棄・相手アタック時に機獣回復） ===")
{
    const s = game("084-handadded")
    put(s, "p1", C084, 0)
    put(s, "p1", C084, 0) // 2つあれば両方発火（Q22836）
    const oppSrc = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.players.p2.hand = Array.from({ length: 8 }, () => VANILLA)
    resolveAction(s, "p2", oppSrc, { type: "draw", count: 3 }, undefined, ["red"], "magic")
    assert(s.players.p2.hand.length === 5, "084-e1: 2つで3枚+3枚破棄させる")

    const s2 = game("084-refresh", "attack")
    put(s2, "p1", C084, 1) // Lv2
    const kijyu = put(s2, "p1", C034, 1)
    kijyu.isRested = true
    const atk = put(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    assert(handleAction(s2, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手アタック")
    assert(!kijyu.isRested, "084-e2: 相手アタック時に機獣1体を回復")

    const s3 = game("084-refresh-lv1", "attack")
    put(s3, "p1", C084, 0) // Lv1
    const kijyu3 = put(s3, "p1", C034, 1)
    kijyu3.isRested = true
    const atk3 = put(s3, "p2", VANILLA, 1)
    s3.turnPlayer = "p2"
    handleAction(s3, "p2", { type: "attack", instanceId: atk3.instanceId })
    assert(kijyu3.isRested, "084-e2(動かない): Lv1では回復しない")
}

console.log("=== 13. BS43-RV018 デュラクダール（重装甲紫/緑/白・Lv2虚神煌臨条件置換） ===")
{
    const s = game("rv018-armor")
    const me = put(s, "p1", RV018, 1)
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["green"], "spirit")
    assert(s.players.p1.field.spirits.includes(me), "RV018-e1: 相手の緑の効果を受けない")
    resolveAction(s, "p2", opp, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.includes(me), "RV018-e1(動かない): 赤の効果は受ける")

    const s2 = game("rv018-replace", "attack")
    put(s2, "p1", RV018, 2) // Lv2
    const host = put(s2, "p1", C038, 1) // コスト3 Lv1
    const dummy = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [KYOSHIN_KOURIN] // 通常条件はコスト6以上＆Lv3以上
    handleAction(s2, "p1", { type: "attack", instanceId: dummy.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "RV018-e2: 条件をコスト3以上＆Lv1以上にして虚神を煌臨")

    const s3 = game("rv018-replace-lv1", "attack")
    put(s3, "p1", RV018, 1) // Lv1
    const host3 = put(s3, "p1", C038, 1)
    const dummy3 = put(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [KYOSHIN_KOURIN]
    handleAction(s3, "p1", { type: "attack", instanceId: dummy3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host3.instanceId }) !== null, "RV018-e2(動かない): Lv1では置換しない")
}

console.log("=== 14. BS43-RV019 獣機合神セイ・ドリガン（煌臨機獣/武装コスト3以上・相手ステップBP+/疲労ブロック・指定アタック義務・アタック/ブロック時バウンス） ===")
{
    const s = game("rv019-kourin", "attack")
    const host = put(s, "p1", C038, 1) // 機獣コスト3
    const dummy = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [RV019]
    handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "RV019-e1: 機獣コスト3以上に煌臨")

    const s2 = game("rv019-bp-block", "attack")
    const me = put(s2, "p1", RV019, 1)
    me.isRested = true
    const bpOwnTurn = effectiveBp(s2, "p1", me)
    s2.turnPlayer = "p2"
    refreshLevelAsOverrides(s2)
    assert(effectiveBp(s2, "p1", me) === bpOwnTurn + 5000, "RV019-e2: 相手アタックステップにBP+5000")
    const atk = put(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手アタック")
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "block", instanceId: me.instanceId }) === null, "RV019-e3: 疲労状態でブロックできる")

    const s3 = game("rv019-must", "attack")
    put(s3, "p1", RV019, 3) // Lv2
    put(s3, "p2", VANILLA, 1) // BP1000
    s3.turnPlayer = "p2"
    s3.priorityPlayer = "p2"
    assert(handleAction(s3, "p2", { type: "nextPhase" }) !== null, "RV019-e4: BP13000以下は可能なら指定アタックしないとステップを終えられない")

    const s4 = game("rv019-attack", "attack")
    const atk4 = put(s4, "p1", RV019, 4) // Lv3
    const opp4 = put(s4, "p2", VANILLA, 1)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "RV019アタック")
    assert(!s4.players.p2.field.spirits.includes(opp4), "RV019-e5: Lv3アタック時に相手1体を手札へ")

    const s5 = game("rv019-block", "attack")
    const blocker = put(s5, "p1", RV019, 4) // Lv3
    const atk5 = put(s5, "p2", VANILLA, 1)
    const oppOther = put(s5, "p2", VANILLA, 1)
    s5.turnPlayer = "p2"
    assert(handleAction(s5, "p2", { type: "attack", instanceId: atk5.instanceId, targetSpiritInstanceId: blocker.instanceId }) === null, "RV019ブロック（指定アタックを受ける）")
    assert(s5.players.p2.field.spirits.length === 1, "RV019-e6: Lv3ブロック時に相手1体を手札へ")
    assert(oppOther !== undefined, "RV019相手")
}

console.log("=== 15. BS43-RV020 要塞騎神オーディーンType-X（Sバースト手札2枚につきバウンス・Lv3全色重装甲） ===")
{
    const s = game("rv020-burst")
    const victim = put(s, "p1", VANILLA, 1)
    const o1 = put(s, "p2", VANILLA, 1)
    const o2 = put(s, "p2", VANILLA, 1)
    const o3 = put(s, "p2", VANILLA, 1)
    const opp = put(s, "p2", C034, 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 5枚→2体
    placeBurst(s, "p1", RV020)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { cost: { max: 1 } } }, undefined, ["white"], "spirit")
    answerChoices(s)
    assert(!s.players.p1.field.spirits.includes(victim), "RV020前提: 自分スピリットが破壊された")
    assert(s.players.p2.field.spirits.length === 2, "RV020-e1: 相手手札5枚で相手スピリット2体を手札へ")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RV020), "RV020-e1: 発揮後に無償召喚")
    assert(o1 !== undefined && o2 !== undefined && o3 !== undefined, "RV020相手")

    const s2 = game("rv020-armor")
    const me = put(s2, "p1", RV020, 4) // Lv3
    const opp2 = put(s2, "p2", VANILLA, 1)
    for (const color of ["red", "purple", "green", "white", "yellow", "blue"] as const) {
        resolveAction(s2, "p2", opp2, { type: "destroy", count: 1 }, undefined, [color], "spirit")
        assert(s2.players.p1.field.spirits.includes(me), `RV020-e2: Lv3で相手の${color}の効果を受けない`)
    }
    me.cores = 2 // Lv2
    refreshLevelAsOverrides(s2)
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!s2.players.p1.field.spirits.includes(me), "RV020-e2(動かない): Lv2では受ける")
}

console.log("すべてのチェックに合格しました 🎉（part1924）")
