// SD27（赤）の期待値テストの共通部品。part1125〜1127 が使う。処理順の表は docs/design/SD27_PLAN_red.md（ult-plans ワークツリー）
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { B1, B2, B3, B4, B5, B6, B7, BRAVE3, NOISE, VAN, ans, nm, pickOption, skip, top, verify, yes } from "./sd24blue"
import { LOWU, N011, N012, OPP_U, R4, U009, U010, tryAns } from "./sd19red"
import { DINO, FLAME, MYOL, QSAND, RATA, castAfterBlock, pick } from "./sd20white"
import { costCard, deckLines, foe, foeName, foeUlt, foeUltName } from "./sd23yellow"
import { RW, ULT_BRAVE, tired, gone, summoned } from "./sd25red"

export { B1, B2, B3, B4, B5, B6, B7, BRAVE3, NOISE, VAN, ans, nm, pickOption, skip, top, verify, yes, LOWU, N011, N012, OPP_U, R4, U009, U010, tryAns }
export { DINO, FLAME, MYOL, QSAND, RATA, castAfterBlock, pick, costCard, deckLines, foe, foeName, foeUlt, foeUltName, RW, ULT_BRAVE, tired, gone, summoned, scenario }
export type { ScenarioCtx }

export const C001 = "SD27-001"
export const C002 = "SD27-002"
export const C003 = "SD27-003"
export const C004 = "SD27-004"
export const U005 = "SD27-005"
export const B006 = "SD27-006"
export const UX01 = "SD27-X01"
export const UX02 = "SD27-X02"
export const SHIELD = "SD06-016" // 絶甲氷盾（白マジック・コスト4・バースト：ライフ減少後）。相手のバースト役
export const N001 = "ピクシスリザード"
export const N002 = "ワイバーン・ベラ"
export const N003 = "エリダヌス・ドラゴン"
export const N004 = "時の監視者ホロロ・ギウム"
export const N005 = "創星龍バイアー"
export const N006 = "光導星剣ゾディアックソード"
export const NX01 = "創星龍トレミー"
export const NX02 = "究極星アルティメット・ゾディアック"

export const verifySD27 = (): void => {
    verify(C001, N001, "spirit", 1, "red")
    verify(C002, N002, "spirit", 2, "red")
    verify(C003, N003, "spirit", 3, "red")
    verify(C004, N004, "spirit", 5, "red")
    verify(U005, N005, "ultimate", 3, "red")
    verify(B006, N006, "brave", 3, "red")
    verify(UX01, NX01, "ultimate", 7, "red")
    verify(UX02, NX02, "ultimate", 9, "red")
    assert(getCard(U005).family.includes("神星") && getCard(B006).family.includes("光導"), "005 は神星・006 は光導")
}
export const verifyParts = (): void => {
    verify(QSAND, "クイックサンド・ドラゴン", "spirit", 4, "red")
    verify(FLAME, "フレイムサイクロン", "magic", 5, "red")
    verify(DINO, "ディノハウンド", "spirit", 2, "red")
    verify(MYOL, "神機ミョルニール", "spirit", 2, "white")
    verify(RATA, "ラタトスカ", "spirit", 1, "white")
    verify(SHIELD, "絶甲氷盾", "magic", 4, "white")
    verify(U009, "ドラグノ究極兵", "ultimate", 5, "red")
    verify(U010, "アルティメット・マ・グー", "ultimate", 6, "red")
    verify(N011, "狩る者の集落", "nexus", 3, "red")
    verify(N012, "赤き黎明の空", "nexus", 4, "red")
    verify(B1, "槍兵のジェフリー", "spirit", 1, "blue")
    verify(B2, "暴れトロル", "spirit", 2, "blue")
    verify(B3, "人馬巨兵ダンストン", "spirit", 3, "blue")
    verify(BRAVE3, "剣鎧竜バスター・ドラゴン", "brave", 3, "red")
}

// ---- テスト用の偽カード（効果の無いもの。名前は場面の表示にそのまま出る） ----
// 系統「光導」のスピリット（Lv1＝1コア BP2000。赤・シンボル赤1つ）。軽減は reduction で指定
export function light(cost: number, name: string, reduction: string[] = []): string {
    const id = `TEST-LIGHT-${name}`
    CARD_DB.set(id, { ...getCard(VAN), cardId: id, name, family: ["光導"], cost, reduction, levels: [{ level: 1, cores: 1, bp: 2000 }], effects: [] } as never)
    return id
}
// 系統「光導」でないスピリット（光導との違い以外は light と同じ）
export function plain(cost: number, name: string, reduction: string[] = []): string {
    const id = `TEST-PLAIN-${name}`
    CARD_DB.set(id, { ...getCard(VAN), cardId: id, name, family: ["地竜"], cost, reduction, levels: [{ level: 1, cores: 1, bp: 2000 }], effects: [] } as never)
    return id
}
// Lv1〜Lv3 を持つ光導スピリット（X02-3 の「最高Lv」用。Lv1＝1コア BP2000／Lv2＝2コア BP3000／Lv3＝3コア BP4000）
export function light3(name: string, family = "光導"): string {
    const id = `TEST-LIGHT3-${family}-${name}`
    CARD_DB.set(id, { ...getCard(VAN), cardId: id, name, family: [family], cost: 2, reduction: [], levels: [{ level: 1, cores: 1, bp: 2000 }, { level: 2, cores: 2, bp: 3000 }, { level: 3, cores: 3, bp: 4000 }], effects: [] } as never)
    return id
}
// 系統「光導」のブレイヴ（合体条件なし・コスト3・効果なし）。draw を true にすると『このブレイヴの召喚時』にドロー1
export function lightBrave(name: string, draw = false, cost = 3): string {
    const id = `TEST-LBRAVE-${name}`
    const effects = draw ? [{ id: `${id}-e1`, kind: "triggered", trigger: "onSummon", levels: null, optional: false, action: { type: "draw", count: 1 } }] : []
    CARD_DB.set(id, { ...getCard(BRAVE3), cardId: id, name, family: ["光導"], cost, reduction: [], braveCondition: { kind: ["spirit", "ultimate"] }, effects } as never)
    return id
}
export function plainBrave(name: string): string {
    const id = `TEST-PBRAVE-${name}`
    CARD_DB.set(id, { ...getCard(BRAVE3), cardId: id, name, family: ["機竜"], cost: 3, reduction: [], braveCondition: { kind: ["spirit", "ultimate"] }, effects: [] } as never)
    return id
}
// 召喚時／ブロック時に BP6000以下の相手のスピリット1体を破壊する、効果の発生源役（005-2 用。family で光導かどうかを変える）
export function destroyer(name: string, family: string, trigger: "onSummon" | "onBlock"): string {
    const id = `TEST-DESTROYER-${name}`
    CARD_DB.set(id, {
        ...getCard(QSAND),
        cardId: id,
        name,
        family: [family],
        cost: 1,
        reduction: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [{ id: `${id}-e1`, kind: "triggered", trigger, levels: [1], optional: false, ...(trigger === "onBlock" ? { eventTarget: "ignore" } : {}), action: { type: "destroy", count: 1, filter: { maxBp: 6000 } } }],
    } as never)
    return id
}
// 合体先になれる、効果の無いアルティメット（コスト6・Lv3＝1コア BP9000。006-4 の【合体中】用）
export const U6 = "TEST-U6"
CARD_DB.set(U6, { ...getCard(OPP_U), cardId: U6, name: "合体先のU", cost: 6, levels: [{ level: 3, cores: 1, bp: 9000 }], effects: [] } as never)
// 青のスピリット（コスト2・3、Lv1＝1コア。召喚条件の場面で支払いに使う。赤の軽減に影響しない）
export function blueCost(cost: number): string {
    const id = `TEST-BLUE-COST${cost}`
    CARD_DB.set(id, { ...getCard(B1), cardId: id, name: `青コスト${cost}役`, cost, reduction: [], levels: [{ level: 1, cores: 1, bp: 2000 }], effects: [] } as never)
    return id
}
// 印刷コスト c の札（Uトリガーで相手のデッキの上に置く。7 までは実在のバニラ、8 以上は偽）
export function cardOfCost(c: number): string {
    if (c <= 7) return costCard(c)
    const id = `TEST-COSTCARD-${c}`
    CARD_DB.set(id, { ...getCard(B1), cardId: id, name: `コスト${c}の札`, cost: c, reduction: [], effects: [] } as never)
    return id
}
export const costCardName = (c: number): string => getCard(cardOfCost(c)).name

// ---- 選択待ちの答え方 ----
const idxOf = (t: ScenarioCtx, zone: string | undefined, owner: string, name: string, indices: number[]): number | undefined => {
    const p = t.state.players[owner as "p1" | "p2"]
    const list = zone === "trash" ? p.trashCards : zone === "reveal" ? (t.state.revealedCards?.cardIds ?? []) : p.hand
    return indices.find((i) => list[i] !== undefined && getCard(list[i] as string).name === name)
}
// カードを選ぶ待ちに1枚だけ答える（選び終えての確定はしない）。選べたら true
export function pickOneCard(t: ScenarioCtx, name: string): boolean {
    const pc = t.state.pendingChoice
    if (!pc || pc.kind !== "card") return false
    const i = idxOf(t, pc.cardZone, pc.cardOwner ?? pc.pid, name, pc.cardIndices ?? [])
    if (i === undefined) return false
    if (pc.orderPick) {
        // 順番選択（#1784）は指した1枚を先頭に、残りは今の順で1回に返す
        const keys = pc.orderPick.keys
        t.act(pc.pid === t.me ? "me" : "opp", { type: "resolveChoice", order: [String(i), ...keys.filter((k) => k !== String(i))] })
        return true
    }
    t.act(pc.pid === t.me ? "me" : "opp", { type: "resolveChoice", cardIndex: i })
    return true
}
// カードを選ぶ待ち（手札・トラッシュ・オープンしたカード）に、名前の順で答える。選び終えたら（または選べるものが無ければ）選択を終える。待ちが無ければ何もしない
export function pickCards(t: ScenarioCtx, ...names: string[]): void {
    const pc0 = t.state.pendingChoice
    if (pc0?.orderPick) {
        // 順番選択（#1784）は名前の順に並べ、残りは今の順で order 1回に返す
        const keys = pc0.orderPick.keys
        const head = names.flatMap((name) => keys.filter((k, i) => getCard(pc0.orderPick!.cardIds[i]!).name === name))
        t.act(pc0.pid === t.me ? "me" : "opp", { type: "resolveChoice", order: [...new Set([...head, ...keys])] })
        return
    }
    const left = [...names]
    for (let n = 0; n < names.length + 3; n++) {
        const pc = t.state.pendingChoice
        if (!pc || pc.kind !== "card") return
        const who = pc.pid === t.me ? "me" : "opp"
        const want = left[0]
        const i = want === undefined ? undefined : idxOf(t, pc.cardZone, pc.cardOwner ?? pc.pid, want, pc.cardIndices ?? [])
        if (i === undefined) {
            t.act(who, { type: "resolveChoice" })
            return
        }
        left.shift()
        t.act(who, { type: "resolveChoice", cardIndex: i })
    }
}
// 効果の待ちを計画に沿って最後まで答える（場面の本題でない確認・選択の形に依存しないため）。計画に無い待ちが出たら止める
export interface Drive {
    confirm?: boolean // 「発動する」の確認。省略は発動する。false で断る
    cards?: string[] // カードを選ぶ待ちで、この順に選ぶ（無くなれば終える）
    braves?: Record<string, "spirit" | "combine"> // ブレイヴの召喚で、カード名ごとに「スピリット状態」か「合体」か
    hosts?: string[] // 合体先・対象をラベルで指す（待ちの候補に入っているものを選ぶ）
    declare?: number // 枚数を宣言する待ちで、この数以下の最大の選択肢
}
export function drive(t: ScenarioCtx, o: Drive = {}): void {
    const left = [...(o.cards ?? [])]
    // 今召喚しているブレイヴ（「合体させるスピリットを選んでください」は名前を出さないので、手札から選んだ順で追う）
    let current: string | undefined
    let last = ""
    for (let n = 0; n < 40; n++) {
        const pc = t.state.pendingChoice
        if (!pc) return
        const key = `${pc.kind}|${pc.prompt}|${left.length}`
        if (key === last && n > 30) return
        last = key
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.orderPick) {
            // 順番選択（#1784）は計画のカード順に並べ、残りは今の順で order 1回に返す
            const keys = pc.orderPick.keys
            const head = left.flatMap((name) => keys.filter((k, i) => getCard(pc.orderPick!.cardIds[i]!).name === name))
            left.length = 0
            t.act(who, { type: "resolveChoice", order: [...new Set([...head, ...keys])] })
            continue
        }
        if (pc.kind === "card") {
            const i = left[0] === undefined ? undefined : idxOf(t, pc.cardZone, pc.cardOwner ?? pc.pid, left[0], pc.cardIndices ?? [])
            if (i === undefined) {
                t.act(who, { type: "resolveChoice" })
                left.length = 0
            } else {
                current = left.shift()
                t.act(who, { type: "resolveChoice", cardIndex: i })
            }
            continue
        }
        if (pc.kind === "target") {
            // 手札から選んだ順を持たない無償召喚（【X02】など）は、プロンプトに出るブレイヴ名でスピリット状態かを決める
            const named = current ?? Object.keys(o.braves ?? {}).find((name) => pc.prompt.includes(name))
            if (pc.prompt.includes("合体させる") && named !== undefined && o.braves?.[named] === "spirit") {
                t.act(who, { type: "resolveChoice" })
                continue
            }
            let id: string | undefined
            for (const label of o.hosts ?? []) {
                try {
                    const c = t.id(label)
                    if (pc.candidates.includes(c)) id = c
                } catch {
                    /* その個体はまだ場にいない */
                }
            }
            const target = id ?? pc.candidates[0]
            t.act(who, target === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", instanceId: target })
            continue
        }
        const opts = pc.options ?? []
        if (opts.includes("発動する")) {
            t.act(who, o.confirm === false ? { type: "resolveChoice" } : { type: "resolveChoice", option: "発動する" })
            if (o.confirm === false) return
            continue
        }
        // 「召喚する」の確認（手札からの無償召喚）は、confirm: false なら断って終える
        if (opts.includes("召喚する") && o.confirm === false) {
            t.act(who, { type: "resolveChoice" })
            return
        }
        const braveName = Object.keys(o.braves ?? {}).find((name) => pc.prompt.includes(name))
        if (braveName !== undefined) {
            const mode = (o.braves ?? {})[braveName]
            const hit = opts.find((x) => (mode === "combine" ? /合体/.test(x) : /スピリット/.test(x)))
            const o1 = hit ?? opts[0]
            t.act(who, o1 === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", option: o1 })
            continue
        }
        const nums = opts.map((x) => ({ x, v: Number((x.match(/\d+/) ?? [])[0]) })).filter((e) => Number.isFinite(e.v))
        if (o.declare !== undefined && nums.length > 0) {
            const best = nums.filter((e) => e.v <= (o.declare as number)).sort((a, b) => b.v - a.v)[0] ?? nums.sort((a, b) => a.v - b.v)[0]
            t.act(who, { type: "resolveChoice", option: (best as { x: string }).x })
            continue
        }
        if (opts.length === 0) return
        t.act(who, { type: "resolveChoice", option: opts[0] as string })
    }
}

// 召喚条件「自分のコストN以上のスピリット1体以上」（005・X01 共通）。支払いに使う青のスピリットは blueCost(N)。ult の召喚で動く盤面は見ない
export function costConditionScenes(ult: string, name: string, cost: number, min: number): void {
    const ok = blueCost(min)
    const ng = blueCost(min - 1)
    const okName = getCard(ok).name
    scenario({
        name: `sd27-${ult}-cond-ok`,
        start: { me: { spirits: [{ card: ok }], hand: [ult], reserve: cost } },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id(okName), count: 1 }] })
        },
        expect: [`自分.手札: ${name} → なし`, `自分.${name}.場所: なし → アルティメット`, `自分.${okName}.場所: フィールド → なし`, `自分.トラッシュ: なし → ${okName}`],
        ignore: new RegExp(`リザーブ|トラッシュのコア|^自分\\.${name}\\.(疲労|コア|Lv|BP)$|^相手\\.`),
    })
    scenario({
        name: `sd27-${ult}-cond-below`,
        start: { me: { spirits: [{ card: ng }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
    scenario({
        name: `sd27-${ult}-cond-nospirit`,
        start: { me: { nexuses: [{ card: N011, cores: 0 }], ultimates: [{ card: OPP_U }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
}

// Uトリガー（005・X01・X02 共通）の定型の場面。攻撃して、相手のデッキの上のカードを置き、相手がライフで受ける。ヒットの効果は hitSteps／hitLines で場面ごとに渡す
export interface UScene {
    ult: string
    name: string
    cores: number // Uトリガーを行うレベルのコア数
    hitCost: number // この印刷コストの札を置けばヒット（コスト＜アルティメットの今のコスト）
    me?: Record<string, unknown> // 自分側の初期盤面に足すもの（手札・トラッシュ・デッキなど）
    opp?: Record<string, unknown> // 相手側（デッキは deck で上書き）
    label: string // 場面名の区別
    hit: boolean // 置いた札がヒットか（false なら hitCost+1 の札を置く）
    steps?: (t: ScenarioCtx) => void // ヒット効果への答え（攻撃宣言の直後・フラッシュを閉じる前）
    extra: string[] // 本題の変化の行（ヒットの効果ぶん）
    oppTrash?: string[] // 相手のトラッシュに置かれるカードの cardId（省略時は置いた札だけ）
    interactive?: boolean
    noTrigger?: true // Uトリガーを行わないレベル（相手のデッキは動かない）
    ignore?: RegExp
}
export function uScene(o: UScene): void {
    const placed = cardOfCost(o.hit ? o.hitCost : o.hitCost + 1)
    const oppDeck = (o.opp?.deck as string[] | undefined) ?? [placed, ...Array.from({ length: 39 }, () => VAN)]
    const oppDeckN = oppDeck.length
    scenario({
        name: `sd27-${o.ult}-${o.label}`,
        start: { phase: "attack", interactive: o.interactive ?? false, me: { ultimates: [{ card: o.ult, cores: o.cores }], ...(o.me ?? {}) }, opp: { ...(o.opp ?? {}), deck: oppDeck } },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id(o.name) })
            o.steps?.(t)
            t.closeFlash()
            o.steps?.(t) // フラッシュ（トリガーカウンターの窓）を閉じた後に出る待ちにも同じ答えで答える。待ちが無ければ何もしない
            if (t.state.pendingChoice === null && t.state.battle) t.act("opp", { type: "takeLife" })
        },
        expect: [`自分.${o.name}.疲労: false → true`, ...(oppDeckN > 0 && !o.noTrigger ? [`相手.デッキ枚数: ${oppDeckN} → ${oppDeckN - 1}`, `相手.トラッシュ: なし → ${nm(...(o.oppTrash ?? [placed]))}`] : []), ...o.extra],
        ignore: o.ignore ?? /リザーブ|トラッシュのコア|^相手\.ライフ$/,
    })
}
