// data/cards.json の妥当性検証。
//
// **なぜ必要か**: cards.json はランタイムに fs で読み込むため tsc の型検査対象外で、
// データとコードの不整合が実行時（そのカードを実際に使ったとき）まで発覚しない。
// しかも resolveAction は未登録の action.type を引くと `handler is not a function` で
// 対戦中にクラッシュする。過去に「cardId が全面的にズレる」事故も起きている。
//
// 検証の柱は「**コード側を正として突き合わせる**」こと。有効な action.type / keyword は
// ここにハードコードせず ACTION_HANDLERS / KEYWORDS から実行時に取得するので、
// 型やハンドラを追加しても検証側の更新は不要（陳腐化しない）。
//
// 単体実行: npm run validate:cards
// CI では smoke（part61）経由で自動実行される
import { findAccelCostMismatches } from "./check-accel-cost"
import { checkKourinText } from "./check-kourin-text"
import { checkEffectPayText } from "./check-effect-pay-text"
import { checkGrandwalkerCoreText } from "./check-grandwalker-core-text"
import { isValidEffectPay } from "../shared/rules/effectPay"
import * as fs from "node:fs"
import * as path from "node:path"
import ACTION_HANDLERS from "../server/src/logic/actions/index"
import { PAYABLE_TYPES } from "../server/src/logic/actions/pay"
import { findSoulDrivePays } from "../server/src/logic/keywords/soulDrive"
import { KEYWORDS, KEYWORD_GRANT_FORMS, TIMED_KEYWORD_GRANT_FORMS } from "../shared/rules"
import { ALL_ARMOR_NAMES } from "../shared/rules/pierce"
import { COLOR_LABELS } from "../data/constants"
import type { CardData, EffectCounter, GrandwalkerEffectDef } from "../server/src/type"
import { isAllowedRuleCounter, timedEffectComboError } from "../server/src/logic/actions/timedEffect"
import { pickFirstMembers } from "../server/src/logic/actions/simultaneousPickFirstMembers"
import { loadAllCards } from "../data/loadCards"
import { findFacePairIssues } from "../data/validateFaces"
import { findUnknownCardNames } from "./check-card-name-refs"
import { BURST_EVENT_AXES, BURST_EVENTS, FIELD_EVENTS } from "../server/src/types/fieldEvent"
import {
    KEYWORD_ENTRY_AXES,
    KEYWORD_ENTRY_COMMON_AXES,
    KEYWORD_GRANT_AXES,
    KEYWORD_GRANT_COMMON_AXES,
    TIMED_KEYWORD_AXES,
} from "../server/src/types/keyword"
import type { KeywordEntryAxes } from "../server/src/types/keyword"
import {
    REVIVE_ON_DESTROY_COST_AXES,
    REVIVE_ON_DESTROY_COST_MODIFIERS,
    REVIVE_ON_DESTROY_REVIVED_AXES,
    REVIVE_ON_DESTROY_SCOPE_AXES,
    REVIVE_ON_DESTROY_WHEN_AXES,
} from "../server/src/types/effectDefRevive"
import type { ReviveOnDestroyScope } from "../server/src/types/effectDefRevive"
import { checkPayGates } from "./payGateCheck"
import { BOUNCE_STAY_COST_AXES } from "../server/src/logic/bounceStayChoice"
import { activatedPayUnsupportedReason } from "../shared/rules/payResolve"
import { summonConditionCounterSupported } from "../shared/rules/summonGate"
import type { EffectAction } from "../server/src/type"

const VALID_ACTIONS = new Set(Object.keys(ACTION_HANDLERS))
const VALID_PAY_TYPES = new Set<string>(PAYABLE_TYPES)
const VALID_KEYWORDS = new Set(Object.keys(KEYWORDS))
// shared/keywords.ts の表は名前の英字順（末尾に足すと並行の PR が毎回衝突する。2026-12-19）
const KEYWORD_ORDER_PROBLEM = (() => {
    const keys = Object.keys(KEYWORDS)
    const i = keys.findIndex((k, j) => j > 0 && keys[j - 1]!.toLowerCase() > k.toLowerCase())
    return i < 0 ? null : `shared/keywords.ts の KEYWORD_REGISTRY は名前の英字順に並べる（${keys[i - 1]} の後に ${keys[i]} がある）`
})()
const VALID_COLORS = new Set(Object.keys(COLOR_LABELS))
const VALID_TYPES = new Set(["spirit", "nexus", "magic", "brave", "ultimate"])

// TriggerEvent（server/src/type.ts）に対応する誘発イベント名。
// cards.json は型検査対象外のため、trigger 名の改名・削除がここで検出されないと
// 「未登録の trigger は無言で一度も発火しない」まま気づかれない（onBattle→onBattleWin改名事故の再発防止）。
// 手写しだと型への追加に追記漏れが起きるため、型宣言から読む（VALID_FILTER_KEYS と同じ方式）
const VALID_TRIGGERS = (() => {
    const src = fs.readFileSync(path.resolve(__dirname, "..", "server", "src", "type.ts"), "utf-8")
    const at = src.indexOf("export type TriggerEvent =")
    if (at === -1) throw new Error("validate-cards: server/src/type.ts に TriggerEvent の宣言が見つかりません")
    const rest = src.slice(at)
    const next = rest.indexOf("\nexport ", 1)
    const block = next === -1 ? rest : rest.slice(0, next)
    const triggers = new Set([...block.matchAll(/^\s*\| "(\w+)"/gm)].map((m) => m[1]!))
    if (triggers.size === 0) throw new Error("validate-cards: TriggerEvent のメンバーを読み取れませんでした")
    return triggers
})()

// 『』で囲まれた効果は**カテゴリ**で、効果を借りる／発揮させない器は『』付きしか対象にできない
// （docs/design/SEMANTICS_AUDIT.md §3.17）。`trigger` がそのカテゴリそのものなので、
// **印刷テキストにそのカテゴリの『』が1つも無いのに triggered で書いている**ものを検出する。
// カテゴリと trigger は1対多（『バトル時』→ onBattleWin/Lose/End/Start）なので、ここは
// 「そのカテゴリ系の語が『』の中に1つでもあるか」という**必要条件**だけを見る。
//
// ここに載っていない trigger（onRefreshed / onTenshoTarget）は**カテゴリを持たない誘発**。
// 「このスピリットが回復するたび」「【転召】の対象になったとき」は印刷テキストが『』を
// 使わないため、借りる／止める器の対象にもならない。
const TRIGGER_QUOTE_WORDS: Record<string, string[]> = {
    onSummon: ["召喚時", "召喚/破壊時", "召喚/アタック時", "召喚/ブロック時", "召喚/煌臨時"],
    onKourin: ["煌臨時", "煌臨/アタック時", "煌臨/破壊時"],
    onFlip: ["転醒時", "転醒/アタック時", "転醒/破壊時", "転醒/ブロック時"],
    onDeploy: ["配置時", "配置/破壊時"],
    onAttack: ["アタック時", "アタック/ブロック", "アタック/破壊時"],
    onDestroy: ["破壊時", "召喚/破壊時", "煌臨/破壊時"],
    onVanish: ["消滅時", "消滅/破壊時"],
    onBlock: ["ブロック時", "バトル時", "ブロック/破壊時"],
    onBlocked: ["アタック時", "ブロック時", "バトル時"],
    onBattleStart: ["バトル時", "アタック時", "ブロック時"],
    onBattleWin: ["バトル時", "アタック時", "ブロック時"],
    onBattleDestroy: ["バトル時", "アタック時", "ブロック時"],
    onBattleLose: ["バトル時", "アタック時", "ブロック時"],
    onBattleEnd: ["バトル時", "アタック時", "ブロック時"],
    onLifeDealt: ["アタック時"],
    onUnblocked: ["アタック時", "バトル時"],
}

// 上の検査で落ちるが、**直し方が未決**のもの。ここはベースラインではなく「宿題の一覧」で、
// 直したら消す。放置すると借りる器（イビルグライダー等）に借りられ、破壊時封じでも止まる。
// ⚠️ 新しいカードをここに足さないこと。落ちたら直すのが原則
const QUOTE_MISMATCH_KNOWN = new Map<string, string>([
    // 【神速】の下の【連鎖】：連鎖元が【神速】そのもの。「【神速】で召喚したとき」を onSummon＋summonedBy:"soku" で書く（BS19_PLAN §2.15）
    ["BS19-024-e2", "神速の連鎖（召喚時の見出しは無い）"],
    ["BS20-021-e2", "神速の連鎖（召喚時の見出しは無い）"],
    ["BS21-063-e1", "【合体時】「このスピリットが相手によって破壊されたとき」は『』の見出しの無い破壊誘発。破壊待機の列で『破壊時』と同時に解決する（BS21_PLAN §2 の9）"],
    ["SD14-004-e2", "神速の連鎖（召喚時の見出しは無い）"],
    ["BS23-020-e2", "神速の連鎖（召喚時の見出しは無い）"],
    // BS15-X04機獣要塞ナウマンガルド：印刷テキストに『』見出しが無い「相手によって破壊されたとき」節。
    // fieldEvent(selfOnly)にすると、destroySpiritが破壊時トリガーの間instをまだfield.spiritsに残したまま
    // extraSourcesにも同じinstを渡すため、effectSources()とextraSourcesの両方にinstが載って二重発火する
    // （2026-09-17に発見。他のselfOnly併用カードにも影響しうる既知の engine 課題として報告済み）。
    // kind:"triggered" trigger:"onDestroy" はfireTrigger単発呼び出しなので二重発火せず、
    // かつcause:"destroy"限定（deplete除外＝Q3621）も自然に満たすため、こちらを使う
    ["BS15-X04-e1", "見出し無しの「相手によって破壊されたとき」。fieldEvent selfOnlyの二重発火を避けるためtriggered.onDestroyを使用"],
])

// 効果エントリの kind と、その kind の型に宣言されたトップレベルキー。
// EffectDef の union は types/effectDef.ts と types/effectDef<分類>.ts にまたがるため全部を読む。
// 手写しの VALID_KINDS は型184 kind に対し173で、26系の11 kind が未登録だった
// （26系カードを入れた瞬間に正しいデータが「未知の kind」で落ちる）。
// 型宣言から読めば kind の追加・改名に自動で追随する（findUndeclaredEffectKeys と共有）
function readEffectDefDeclared(): Map<string, Set<string>> {
    const typesDir = path.resolve(__dirname, "../server/src/types")
    const typeSrc = fs
        .readdirSync(typesDir)
        .filter((f) => /^effectDef\w*\.ts$/.test(f))
        .map((f) => fs.readFileSync(path.join(typesDir, f), "utf-8"))
        .join("\n")
    if (!typeSrc.includes("export type EffectDef =")) {
        throw new Error("validate-cards: types/effectDef.ts の EffectDef を読み取れませんでした（検査を追随させてください）")
    }
    const declared = new Map<string, Set<string>>()
    for (const block of typeSrc.split(/\n    \| \(?\{/)) {
        const kindLine = /kind:\s*("[^"]+"(?:\s*\|\s*"[^"]+")*)/.exec(block)
        if (!kindLine?.[1]) continue
        const keys = new Set<string>()
        for (const m of block.matchAll(/^\s{6,}(\w+)\??:/gm)) if (m[1]) keys.add(m[1])
        for (const k of kindLine[1].matchAll(/"([^"]+)"/g)) {
            if (k[1]) declared.set(k[1], new Set([...(declared.get(k[1]) ?? []), ...keys]))
        }
    }
    if (declared.size === 0) throw new Error("validate-cards: EffectDef の kind を読み取れませんでした")
    return declared
}

const EFFECT_DEF_DECLARED = readEffectDefDeclared()
const VALID_KINDS = new Set(EFFECT_DEF_DECLARED.keys())

export interface ValidationIssue {
    cardId: string
    message: string
}

// effects の中に現れるすべての action オブジェクトを再帰的に集める
// （triggered.action / magic.action だけでなく、reviveOnDestroy.cost などの入れ子も拾う）
function collectActions(node: unknown, out: { type?: unknown }[]): void {
    if (!node || typeof node !== "object") return
    if (Array.isArray(node)) {
        for (const x of node) collectActions(x, out)
        return
    }
    for (const [key, value] of Object.entries(node)) {
        // action だけでなく if の then/else・pay の cost・sequence の actions の中も集める（入れ子の取りこぼし防止）
        if ((key === "action" || key === "then" || key === "else" || key === "cost") && value && typeof value === "object" && !Array.isArray(value) && typeof (value as { type?: unknown }).type === "string") {
            out.push(value as { type?: unknown })
        }
        if (key === "actions" && Array.isArray(value)) {
            for (const x of value) if (x && typeof x === "object" && typeof (x as { type?: unknown }).type === "string") out.push(x as { type?: unknown })
        }
        collectActions(value, out)
    }
}

// 仮想発生源では意味を成さない「self を参照するアクション」。
// 仮想発生源は場に存在せず resolveAction に self=null が渡るため、これらは不発か誤動作になる
// （TURN_EFFECT_SOURCES.md §4.1）
const SELF_REFERENCING_ACTIONS = new Set([
    "tenshoCoreDump",
    "tenshoSubstituteChoice",
    "onstageSubstituteChoice",
    "markNoRefreshTarget",
])

// action を持つ（＝それ自体が発動側で、貸与の対象にはならない）効果 kind
const ACTION_BEARING_KINDS = new Set([
    "triggered",
    "magic",
    "step",
    "fieldEvent",
    "battleWon",
    "activated",
    "burst", // バーストエリアから発動する側のエントリ（levels概念が無く、貸与対象にもならない。BS14-110天災之禍風：同カードにlendSelfThisTurnを持つ）
    "handActivated", // 手札から使う側のエントリ（BS15-011ミーアバット）。発動側であって貸与対象ではない
    "kourinOriginEffect", // 煌臨元カード自身の節（N2）。貸与対象ではない
    "openedBy", // オープンされたカード自身の節（#1563）。貸与対象ではない
    "accelUseWhenRevealed", // オープンされたカード自身の【アクセル】宣言（F47-27）。貸与対象ではない
])

// lendSelfThisTurn を持つカードの「貸される側」の効果エントリを検査する。
// 貸与を発動するのは action を持つエントリ（マジックの kind:"magic" か、スピリットの
// kind:"triggered" 等）で、貸されるのは継続効果エントリのほう
function checkLentEffects(
    c: CardData,
    add: (cardId: string, message: string) => void,
): void {
    // カードが lentOnly:true を1つでも明示していれば、著者は「貸す側のエントリ」を自分で
    // 指定済み（判定基準にする）。この場合、無印（lentOnly無し）の非action系エントリは
    // 「貸与とは無関係な、この実カード自身の常時効果」と扱い、levels必須チェックの対象から外す
    // （BS10-056蒼天大聖モンゴクウ＝levelAsをlentOnlyで貸しつつ、globalConstraintは実インスタンス側で
    // 常時発揮する別効果。lentOnlyが1つも無いカードでは、従来どおり「貸す側の書き忘れ」を疑って検査する）
    // aura は lentOnly を aura の中に持つ（AuraDef.lentOnly）。エントリ直下と同じ扱いにする
    const isLentOnly = (e: unknown): boolean => (e as { lentOnly?: boolean }).lentOnly === true || (e as { aura?: { lentOnly?: boolean } }).aura?.lentOnly === true
    const hasExplicitLentOnly = c.effects.some(isLentOnly)
    for (const e of c.effects as { id?: string; kind?: string; levels?: unknown; aura?: { target?: string } }[]) {
        // 貸与されるのは**継続効果のエントリだけ**。action を持つ kind（magic / triggered / step /
        // fieldEvent / battleWon / activated）は発動側であって貸与対象ではない。
        // 仮想発生源は field.spirits に入らないため、triggered 等はそもそも発火経路に乗らない。
        // ※ ここを kind:"magic" だけの除外にしていると、スピリットの triggered から
        //   lendSelfThisTurn を撃つ形（BS01-055 エメアント等）で、発動側のエントリ自身と
        //   同一カードの無関係な誘発まで「levels が null でない」と誤って弾かれる
        // ただし lentOnly:true が明示されているエントリは「貸される側」なので検査する
        // （fieldEvent は action 持ちだが、lentOnly を書けば仮想発生源からのみ発火する貸与効果になる。
        //  levels を null 以外で書くと仮想発生源は Lv0 なので**無言で一度も発火しない**）
        const lentOnlyEntry = isLentOnly(e)
        if (!lentOnlyEntry && (ACTION_BEARING_KINDS.has(e.kind ?? "") || e.kind === "keyword" || e.kind === "trashReturnAtStep")) continue
        if (!lentOnlyEntry && hasExplicitLentOnly) continue

        // §2.2: levels が null 以外だと、仮想発生源の currentLevel が 0 のため
        // effectActiveAtLevel が false を返し、**エラーも出ずに一度も発火しない**
        if (e.levels !== null) {
            add(
                c.cardId,
                `貸与効果 ${e.id ?? e.kind} の levels が null でない（仮想発生源は Lv0 のため無言で発火しなくなる。TURN_EFFECT_SOURCES.md §2.2）`,
            )
        }

        // §4.1: aura の target:"self" は仮想発生源では常に不成立
        if (e.kind === "aura" && e.aura?.target === "self") {
            add(c.cardId, `貸与効果 ${e.id ?? e.kind} の aura target が "self"（仮想発生源では成立しない）`)
        }

        // §4.1: self 参照アクションは仮想発生源（self=null）では意味を成さない。
        // ただし kind:"effectGrant" の granted.action は例外：貸与の対象は仮想発生源自身ではなく
        // **誘発を受けた側の実在インスタンス**（fireTriggerがresolveActionへselfInstanceを渡す。
        // triggers.ts collectGrantedTriggerActions/fireTrigger）なので self は常に非null になる
        // （BS12-077インセクトオーラ：voidCoreToSelf を effectGrant 経由でアタックしたスピリットに渡す）
        // fieldEvent も例外：selfMode:"source" でなければ self はイベント対象の実在スピリット（BS22-058 のコアを取られたスピリット）
        const selfIsEventSubject = e.kind === "fieldEvent" && (e as { selfMode?: string }).selfMode !== "source"
        if (e.kind !== "effectGrant" && !selfIsEventSubject) {
            const lent: { type?: unknown; target?: unknown }[] = []
            collectActions([e], lent)
            for (const a of lent) {
                if (typeof a.type === "string" && (SELF_REFERENCING_ACTIONS.has(a.type) || (["destroy", "return", "exhaust", "refresh"].includes(a.type) && a.target === "self") || ((a.type === "timedEffect" || a.type === "placeCores" || a.type === "removeCores") && a.target === "self"))) {
                    add(
                        c.cardId,
                        `貸与効果 ${e.id ?? e.kind} が self 参照アクション "${a.type}" を含む（仮想発生源は場に存在せず self=null になる）`,
                    )
                }
            }
        }
    }
}

// placeCores の取り元に void を含む形の検査（#1424）。
// to:"self"・取り元の配列・count:"any" は複数取り元用の placeCoresGather に回るが、
// そちらは取り元に void を持たず（ボイド置換・増加禁止・上限も通らない）、
// from:"void" を書くと無言で何も置かれない。ボイドから自身へは
// to:"spirit", target:"self"（通常経路）で書く。
function checkPlaceCoresAxes(
    c: CardData,
    add: (cardId: string, message: string) => void,
): void {
    const walk = (node: unknown): void => {
        if (!node || typeof node !== "object") return
        if (Array.isArray(node)) {
            for (const x of node) walk(x)
            return
        }
        const a = node as { type?: unknown; from?: unknown; to?: unknown; count?: unknown; target?: unknown; filter?: { kinds?: unknown }; orReserve?: unknown; orTrash?: unknown; kind?: unknown; flashActivate?: { turn?: unknown; cost?: unknown } }
        // burst の flashActivate（G51-4・F5253-25）：kind:"burst" にだけ、turn:"own"|"opponent" と cost つきで書く
        if (a.flashActivate !== undefined && (a.kind !== "burst" || (a.flashActivate.turn !== "opponent" && a.flashActivate.turn !== "own") || a.flashActivate.cost === undefined)) {
            add(c.cardId, `flashActivate は kind:"burst" に turn:"own"|"opponent" と cost つきで書く（G51-4・F5253-25）`)
        }
        if (a.type === "placeCores") {
            // orTrash（G51-5）：orReserve と併用不可（型でも書けない）。from:"void"・to:"spirit"・数値 count の形だけ
            if (a.orTrash !== undefined && (a.orReserve !== undefined || a.from !== "void" || a.to !== "spirit" || typeof a.count !== "number")) {
                add(c.cardId, `placeCores orTrash は orReserve と併用できず、from:"void"・to:"spirit"・数値 count で書く（G51-5）`)
            }
            const froms = Array.isArray(a.from) ? a.from : [a.from]
            if (froms.includes("void") && (Array.isArray(a.from) || a.to === "self" || a.count === "any")) {
                add(
                    c.cardId,
                    `placeCores の取り元に void を含むのに複数取り元用の形（to:"self"／取り元の配列／count:"any"）になっている（placeCoresGather は void を取り元に持たず無言で何も置かれない。自身へは to:"spirit", target:"self" で書く。#1424）`,
                )
            }
            // アルティメット自身へ置く形は filter.kinds に ultimate が無いと対象判定で外れ、
            // 無言で「対象がいなかった」になる（BS26-049／BS27-053。#1424）
            if (c.type === "ultimate" && a.to === "spirit" && a.target === "self" && !(Array.isArray(a.filter?.kinds) && a.filter.kinds.includes("ultimate"))) {
                add(
                    c.cardId,
                    `アルティメットの placeCores target:"self" に filter:{kinds:["ultimate"]} が無い（対象判定で自身が外れて無言で置かれない。#1424）`,
                )
            }
        }
        for (const value of Object.values(node)) walk(value)
    }
    walk(c.effects)
}

// 記録（recordScope）の消費が枠の入れ子を跨いでいないかの検査（#1491）。
//
// 「直前の対象」等の記録は効果ごとの枠に分かれて持たれる（logic/record.ts）。
// sequence（keepScope なし）と pay は新しい枠を作るので、外側で書いた記録は
// 内側からは読めず、消費側だけが無言で空振りする（BS34-080 舞華ドロー：
// 外側 sequence の bpMinus が記録し、if の内側 sequence の destroy が
// filter.lastTarget を読んで破壊だけ消えた）。
//
// 判定は「新しい枠の内側で記録を読むのに、同じ枠の中で前に実行される
// アクションが1つも無い」形だけを落とす。前に何かあれば、それが記録を
// 書く側でありうるので通す（書く側の種類までは見ない。誤検出で正しい
// データを止めないため）。枠の外（効果の入口）で読む形は、誘発側が
// 記録を渡す場合があるので対象外。
const RECORD_CONSUMER_KEYS = new Set([
    "lastTarget",
    "sameCostAsLastTarget",
    "sameNameAsLastTarget",
    "maxBpAsLastTarget",
    "lastTargetMatches",
    "lastCombined",
    "lastEmptied",
])
const RECORD_COUNTERS = new Set([
    "lastTargetCount",
    "lastCost",
    "lastMoved",
    "lastDestroyedCount",
    "lastDestroyedSymbols",
    "lastDrawn",
    "lastCores",
    "lastPlacedCores",
    "lastEmptiedSpirits",
    "lastNexusCost",
    "lastBp",
])

type RecordNode = Record<string, unknown>
const isRecordNode = (v: unknown): v is RecordNode =>
    !!v && typeof v === "object" && !Array.isArray(v) && typeof (v as RecordNode).type === "string"

// 子アクションの組。組の中は順に実行され前の記録を読める。
// tag が違う組同士はどれか1つだけ実行される（if の分岐・モード選択）ので
// 互いの記録は読めない。uTrigger の hitBonus は hit の後続なので tag を揃える
function recordChildGroups(node: RecordNode): { tag: string; actions: RecordNode[] }[] {
    const t = node.type
    const list = (v: unknown): RecordNode[] => (Array.isArray(v) ? v.filter(isRecordNode) : [])
    if (t === "sequence" || t === "simultaneous") return [{ tag: "seq", actions: list(node.actions) }]
    if (t === "pay") return [{ tag: "seq", actions: [node.cost, node.then].filter(isRecordNode) }]
    if (t === "if") {
        return [
            ...(isRecordNode(node.then) ? [{ tag: "then", actions: [node.then] }] : []),
            ...(isRecordNode(node.else) ? [{ tag: "else", actions: [node.else] }] : []),
        ]
    }
    if (t === "chooseActionMode") {
        const modes = Array.isArray(node.modes) ? node.modes : []
        return modes.map((m, i) => ({ tag: `mode${i}`, actions: m && typeof m === "object" ? list((m as RecordNode).actions) : [] }))
    }
    if (t === "uTrigger") {
        const bonus = Array.isArray(node.hitBonus) ? node.hitBonus : []
        return [
            { tag: "hit", actions: list(node.hit) },
            { tag: "xu", actions: list(node.xu) },
            ...bonus.map((b) => ({ tag: "hit", actions: b && typeof b === "object" ? list((b as RecordNode).actions) : [] })),
        ]
    }
    const kids: RecordNode[] = []
    for (const [k, v] of Object.entries(node)) {
        if (k === "filter" || k === "cond" || k === "condition") continue
        if (isRecordNode(v)) kids.push(v)
        else if (Array.isArray(v)) kids.push(...v.filter(isRecordNode))
    }
    return kids.map((k, i) => ({ tag: `kid${i}`, actions: [k] }))
}

const isRecordBoundary = (node: RecordNode): boolean =>
    (node.type === "sequence" && node.keepScope !== true) || node.type === "pay"

// オープンした中から枚数指定で動かす → 残りを戻す（count:"all"）→ if が直前に動かしたカードを読む、の並びを止める。
// 残りを戻した記録で上書きされ、動かさなかったカードを「動かした」と読む（BS47-X03。2026-12-27）
function checkRevealedRestBeforeIf(c: CardData, add: (cardId: string, message: string) => void): void {
    const visit = (id: string, n: unknown): void => {
        if (Array.isArray(n)) {
            const revealed = n.filter(isRecordNode)
            for (let i = 0; i + 2 < revealed.length; i++) {
                const [move, rest, cond] = [revealed[i]!, revealed[i + 1]!, revealed[i + 2]!]
                const fromRevealed = (x: RecordNode): boolean => x.type === "moveCards" && x.from === "revealed"
                if (fromRevealed(move) && move.count !== "all" && fromRevealed(rest) && rest.count === "all" && cond.type === "if" && /"last"|"lastAll"|"lastMoved"|"lastCost"/.test(JSON.stringify(cond.cond)))
                    add(c.cardId, `${id}：オープンした残りを戻したあとの if は、動かしたカードを見られない。if を先に置き、残りを戻すのは then と else の両方に入れる`)
            }
            for (const x of n) visit(id, x)
        } else if (n !== null && typeof n === "object") for (const v of Object.values(n)) visit(id, v)
    }
    for (const e of c.effects) visit(String((e as { id?: unknown }).id), e)
}

function checkRecordScopeConsumers(
    c: CardData,
    add: (cardId: string, message: string) => void,
): void {
    type Node = RecordNode
    const isNode = isRecordNode

    // ノード自身の欄（入れ子アクションの中を除く）にある記録の消費マーカー
    const consumerKinds = (node: Node): string[] => {
        const kinds: string[] = []
        const walk = (n: unknown, depth: number): void => {
            if (Array.isArray(n)) {
                for (const x of n) walk(x, depth + 1)
                return
            }
            if (!n || typeof n !== "object") {
                if (typeof n === "string" && RECORD_COUNTERS.has(n)) kinds.push(n)
                return
            }
            if (depth > 0 && isNode(n)) return
            for (const [k, v] of Object.entries(n)) {
                if (RECORD_CONSUMER_KEYS.has(k) && v !== false && v !== undefined && v !== null) kinds.push(k)
                if ((k === "last" || k === "lastAll") && v && typeof v === "object") kinds.push(`cond.${k}`)
                if (k === "target" && v === "lastTargets") kinds.push("target:lastTargets")
                walk(v, depth + 1)
            }
        }
        walk(node, 0)
        if (node.type === "moveUnder") kinds.push("moveUnder")
        // { lastTargetBp: true } は timedEffect の content 等、type を持つ入れ子の中にも書ける
        const walkBp = (n: unknown): void => {
            if (Array.isArray(n)) {
                for (const x of n) walkBp(x)
                return
            }
            if (!n || typeof n !== "object") return
            if ("lastTargetBp" in n) kinds.push("lastTargetBp")
            for (const v of Object.values(n)) walkBp(v)
        }
        walkBp(Object.fromEntries(Object.entries(node).filter(([k]) => !["actions", "then", "else", "cost"].includes(k))))
        return kinds
    }

    // depth＝新しい枠（sequence keepScope なし／pay）の入れ子の深さ。
    // preceding＝同じ枠の中で前に実行されうるアクションの数
    const walkAction = (node: Node, depth: number, preceding: number): void => {
        const kinds = consumerKinds(node)
        if (kinds.length > 0 && depth >= 1 && preceding === 0) {
            add(
                c.cardId,
                `${String(node.type)} が記録（${[...new Set(kinds)].join("・")}）を読むが、同じ記録の枠の中で前に実行されるアクションが無い（sequence keepScope なし／pay は新しい枠を作るため外側の記録は読めず無言で空振りする。内側 sequence に keepScope:true を付けるか、記録する側を同じ枠へ入れる。#1491）`,
            )
        }
        const boundary = isRecordBoundary(node)
        for (const { actions: group } of recordChildGroups(node)) {
            let before = boundary ? 0 : preceding
            for (const kid of group) {
                walkAction(kid, boundary ? depth + 1 : depth, before)
                before += 1
            }
        }
    }

    for (const e of c.effects as unknown as Node[]) {
        for (const v of Object.values(e)) {
            if (isNode(v) && VALID_ACTIONS.has(v.type as string)) walkAction(v, 0, 0)
            else if (v && typeof v === "object" && !Array.isArray(v) && isNode((v as Node).action)) {
                walkAction((v as Node).action as Node, 0, 0)
            }
        }
    }
}

// 記録（recordScope）の書き側が使われていない形の検査（#1491 の続き）。
//
// 明示的に記録を指示する軸（onlyRecordNewlyZero・recordOnlyRefreshed・
// recordMovedTargets・recordHost）と、記録だけが仕事の designate は、
// どれも recordTargets（lastTargets）に書く。同じ枠の中で後から読む側が
// 1つも無ければ、その記録は無言で捨てられている（舞華ドロー修正前は
// 外側の記録がまさにこれで、内側に無関係な先行アクションがある形は
// 消費側の検査では落とせない。BSC23-007 は cond.last＝lastMoved を読む
// 形で書かれていて、記録した lastTargets を誰も読まず後半が死んでいた）。
//
// 暗黙の記録（destroy が lastMoved／lastDestroyedCount を書く等）は対象外。
// 記録は副産物で、読まれないのが通常（全カードで該当アクション4765件中
// 4560件は後続の消費が無い）ため、落とすと誤検出しか出ない。
const RECORD_WRITER_AXES = ["onlyRecordNewlyZero", "recordOnlyRefreshed", "recordMovedTargets", "recordHost"]
const LAST_TARGETS_KEYS = new Set([
    "lastTarget",
    "sameCostAsLastTarget",
    "sameNameAsLastTarget",
    "maxLv1BpOfLastTarget",
    "maxBpAsLastTarget",
    "lastTargetMatches",
    "combineToLastTarget",
])
const LAST_TARGETS_COUNTERS = new Set(["lastTargetCount", "lastBp"])

function checkRecordScopeWriters(
    c: CardData,
    add: (cardId: string, message: string) => void,
): void {
    // ノード自身の欄（入れ子アクションの中を除く）が lastTargets を読むか
    const readsLastTargets = (node: RecordNode): boolean => {
        if (node.type === "moveUnder" || node.type === "redistributeCores") return true
        let found = false
        const walk = (n: unknown, depth: number): void => {
            if (found) return
            if (Array.isArray(n)) {
                for (const x of n) walk(x, depth + 1)
                return
            }
            if (!n || typeof n !== "object") {
                if (typeof n === "string" && LAST_TARGETS_COUNTERS.has(n)) found = true
                return
            }
            if (depth > 0 && isRecordNode(n)) return
            for (const [k, v] of Object.entries(n)) {
                if (LAST_TARGETS_KEYS.has(k) && v !== false && v !== undefined && v !== null) found = true
                if (k === "target" && v === "lastTargets") found = true
                walk(v, depth + 1)
            }
        }
        walk(node, 0)
        if (found) return true
        // { lastTargetBp: true } と、instanceId 無しの compareBy instanceBp
        // （timedEffect の content 等、type を持つ入れ子の中にも書ける）
        const walkContent = (n: unknown): void => {
            if (found || !n || typeof n !== "object") return
            if (Array.isArray(n)) {
                for (const x of n) walkContent(x)
                return
            }
            const o = n as RecordNode
            if ("lastTargetBp" in o) found = true
            if (o.type === "compareBy" && o.by === "instanceBp" && o.instanceId === undefined) found = true
            for (const v of Object.values(o)) walkContent(v)
        }
        walkContent(Object.fromEntries(Object.entries(node).filter(([k]) => !["actions", "then", "else", "cost"].includes(k))))
        return found
    }

    // 実行順の列に展開する。scope＝記録の枠の同一性、
    // inheritedScopes＝pay.then が外側の lastTargets をフォールバック参照できる枠（pay.ts）、
    // path＝分岐（if の then/else 等）の選択の列。書き手の後で消費が
    // 実行されうるのは、列で後ろにあり分岐の選択が矛盾しないとき
    type Flat = { node: RecordNode; scope: number; inheritedScopes: number[]; path: string[] }
    const flatten = (root: RecordNode): Flat[] => {
        const out: Flat[] = []
        let scopeSeq = 0
        const walk = (node: RecordNode, scope: number, inheritedScopes: number[], path: string[]): void => {
            const index = out.length
            out.push({ node, scope, inheritedScopes, path })
            const childScope = isRecordBoundary(node) ? ++scopeSeq : scope
            const groups = recordChildGroups(node)
            const branching = new Set(groups.map((g) => g.tag)).size > 1
            for (const { tag, actions } of groups) {
                const p = branching ? [...path, `${index}:${tag}`] : path
                for (const kid of actions) {
                    const nextInherited =
                        node.type === "pay" && kid === node.then
                            ? [...inheritedScopes, scope]
                            : isRecordBoundary(node)
                              ? []
                              : inheritedScopes
                    walk(kid, childScope, nextInherited, p)
                }
            }
        }
        walk(root, 0, [], [])
        return out
    }
    const compatible = (writerPath: string[], consumerPath: string[]): boolean => {
        const chosen = new Map(consumerPath.map((s) => s.split(":") as [string, string]))
        return writerPath.every((s) => {
            const [id, gi] = s.split(":")
            return !chosen.has(id!) || chosen.get(id!) === gi
        })
    }

    for (const e of c.effects as unknown as RecordNode[]) {
        for (const v of Object.values(e)) {
            const roots: RecordNode[] = []
            if (isRecordNode(v) && VALID_ACTIONS.has(v.type as string)) roots.push(v)
            else if (v && typeof v === "object" && !Array.isArray(v) && isRecordNode((v as RecordNode).action)) {
                roots.push((v as RecordNode).action as RecordNode)
            }
            for (const root of roots) {
                const flat = flatten(root)
                flat.forEach((item, i) => {
                    const axes = RECORD_WRITER_AXES.filter((a) => item.node[a] === true)
                    if (item.node.type === "designate") axes.push("designate")
                    if (axes.length === 0) return
                    const used = flat
                        .slice(i + 1)
                        .some((f) => (f.scope === item.scope || f.inheritedScopes.includes(item.scope)) && compatible(item.path, f.path) && readsLastTargets(f.node))
                    if (!used) {
                        add(
                            c.cardId,
                            `${String(item.node.type)}（${axes.join("・")}）が記録（lastTargets）を書くが、同じ記録の枠の中で後から読むアクションが無い（記録が無言で捨てられている。読む側が別の枠にあるなら keepScope:true、cond.last 等の別の記録を読んでいるなら読み方を直す。#1491）`,
                        )
                    }
                })
            }
        }
    }
}

// costMod の mode:"set"（コスト置換。BS05 パントマイスター／ゴッドスピード／BS10-059フォート・ゴレム）の検査。
//
// 加算側（costModTotal）は colorFilter / cardType / side / phaseTurn / condition:{ownFamilyCountAtLeast} を見るが、
// 置換側（costSetOverride）が見るのは levels / familyFilter / keywordFilter / costFilter / nameContains / cardTypeFilter / zones と、
// scope:"self" のときだけの condition:{ownNexusAtLeast} だけ。
// 同じ kind に両方のフィールドが同居できる型なので、置換に加算側のフィルタを書くと
// **絞り込みが無言で無視され、全カードに置換が適用される**（エラーも出ない）。
// 現行データ（BS05-030 / BS05-073）は該当しないが、将来「相手の◯色のカードのコストを△にする」を
// 書いた瞬間に発現するため、データ側で落とす。
const COST_SET_UNSUPPORTED = ["cardType", "side", "phaseTurn"] as const

function checkCostSetEffects(
    c: CardData,
    add: (cardId: string, message: string) => void,
): void {
    for (const e of c.effects as {
        id?: string
        kind?: string
        mode?: string
        amount?: unknown
        setTo?: unknown
        scope?: unknown
        condition?: unknown
    }[]) {
        if (e.kind !== "costMod" || e.mode !== "set") continue
        for (const field of COST_SET_UNSUPPORTED) {
            // phaseTurn は場の発生源なら entryActive が読む（2026-11-02）。手札のカード自身（scope:"self"）でも
            // zones が手札／トラッシュだけなら zoneCardCostAs が読む（P16-05）。デッキ等の出どころでは読まないので、その形は落とす
            if (field === "phaseTurn" && e.scope !== "self") continue
            if (field === "phaseTurn" && Array.isArray((e as { zones?: unknown }).zones) && ((e as { zones: unknown[] }).zones).every((z) => z === "hand" || z === "trash")) continue
            if (field in e) {
                add(
                    c.cardId,
                    `costMod mode:"set" の ${e.id ?? e.kind} に ${field} がある（costSetOverride は参照しないため絞り込みが無言で無視される）`,
                )
            }
        }
        if (e.scope !== undefined && e.scope !== "self") {
            add(c.cardId, `costMod mode:"set" の ${e.id ?? e.kind} の scope が "self" 以外（costSetOverride は "self" しか読まない）`)
        }
        if (
            e.condition !== undefined &&
            !(
                typeof e.condition === "object" &&
                e.condition !== null &&
                ("soulCoreIn" in e.condition ||
                    "ownNexusAtLeast" in e.condition ||
                    "ownLifeAtMost" in e.condition ||
                    "ownTrashFamilyCountAtLeast" in e.condition ||
                    "ownBurstSet" in e.condition ||
                    "opponentSpiritCostAtMost" in e.condition ||
                    "ownNoSpirit" in e.condition ||
                    "ownUltimateAtLeast" in e.condition ||
                    "ownFamilyCountAtLeast" in e.condition ||
                    "ownColorSpiritsAtLeast" in e.condition ||
                    "ownSpiritWithColorOtherThan" in e.condition ||
                    "ownFieldNameAtLeast" in e.condition ||
                    "ownFieldHasNames" in e.condition ||
                    "ownAttackerMatches" in e.condition ||
                    "grandwalkers" in e.condition ||
                    "keywordSpirit" in e.condition ||
                    "deckCount" in e.condition ||
                    "ownFieldMagics" in e.condition ||
                    "opponentFieldMagics" in e.condition ||
                    "count" in e.condition)
            )
        ) {
            add(
                c.cardId,
                `costMod mode:"set" の ${e.id ?? e.kind} の condition が soulCoreIn / ownNexusAtLeast / ownLifeAtMost / ownTrashFamilyCountAtLeast / ownBurstSet / opponentSpiritCostAtMost / ownNoSpirit / ownUltimateAtLeast / ownFamilyCountAtLeast / ownColorSpiritsAtLeast / ownSpiritWithColorOtherThan / ownFieldNameAtLeast / ownFieldHasNames / ownAttackerMatches 形式ではない（costSetOverride が参照しないため絞り込みが無言で無視される）`,
            )
        }
        if ("amount" in e) {
            add(c.cardId, `costMod mode:"set" の ${e.id ?? e.kind} に amount がある（置換には setTo を使用してください）`)
        }
        if (!("setTo" in e)) {
            add(c.cardId, `costMod mode:"set" の ${e.id ?? e.kind} に setTo がない（置換先を指定してください）`)
        }
    }
}

// TargetFilter（対象選択の絞り込み軸）の検査。
//
// 直交化 第2段階（2026-07-30）で cards.json の旧個別フィールド（maxBp / colorFilter …）を
// filter へ移行し、型からも削除した。**JSON は型検査が効かない**ため、旧フィールドを書いても
// TypeScript は何も言わず、normalizeFilter は filter だけを見るので
// 「絞り込みが無言で消えて効果が広く当たる」という最悪の壊れ方をする。ここで落とす。
const LEGACY_FILTER_FIELDS = [
    "maxBp", "maxBpFromSelf", "bpEqualsSelf", "keywordFilter", "colorFilter",
    "notOnlyColor", "familyFilter", "costFilter", "levelFilter", "vanillaFilter",
    "minSymbols", "symbolCount", "excludeSelf",
] as const

// normalizeFilter を通る（＝絞り込みを filter だけで受ける）アクション。
// 新しく filter へ移すアクションを増やしたらここに追記する
const FILTER_ACTIONS = new Set([
    "destroy", "destroyExhausted", "exhaust", "refresh", "timedEffect",
])

// TargetFilter の宣言から軸名を読む（手で並べると軸の追加に追従できない）。宣言が見つからなければ落とす（ファイルを移したときに黙って空にならないため）
const VALID_FILTER_KEYS = (() => {
    const src = fs.readFileSync(path.resolve(__dirname, "..", "server", "src", "types", "targetFilter.ts"), "utf-8")
    const at = src.indexOf("export interface TargetFilter {")
    if (at === -1) throw new Error("validate-cards: types/targetFilter.ts に TargetFilter の宣言が見つかりません")
    const body = src.slice(at)
    const block = body.slice(0, body.indexOf("\n}"))
    return new Set([...block.matchAll(/^ {4}(\w+)\??:/gm)].map((m) => m[1]!))
})()

// filter を部分的にしか見ないアクション。書いた軸が無言で無視されるため、対応軸だけに限定する
const PARTIAL_FILTER_ACTIONS: Record<string, string[]> = {}

// 絞り込み（TargetFilter）を受け取る欄の名前。1か所に集約し、効果データを再帰でたどって
// すべての欄の軸名を VALID_FILTER_KEYS と照らす（checkFilterAxes）。
//
// 背景：従来は ownSpiritMatches／battleOpponentMatches／アクションの filter など決まった場所だけを
// 個別の関数で照らしていて、count の中の絞り込み（BS28-026-e1 の count.ownSpirits）や
// globalConstraint の ownBattler（BS28-023-e2）が見逃された（#832）。
// 欄の名前だけをここに並べれば、新しい欄が増えても再帰が拾う（場所を1つずつ足す必要が無い）。
//
// 欄名の選び方（型の宣言から洗ったものだけを載せる）：
// - `filter`／`subjectFilter`／`partnerFilter`／`ownSpiritMatches`／`battleOpponentMatches` 等、
//   値が TargetFilter（またはその部分型 ResolvedTargetFilter）の欄
// - count の絞り込み軸（EffectCounter／AuraCounter の `{ ownSpirits: TargetFilter }` 等）。
//   `ownTrashCards` は CardPick（TargetFilter ではない）なので入れない
// - `target`／`source`／`from` は文字列のこともある（target:"self" 等）。オブジェクトのときだけ照らす
// - `anyOf` は TargetFilter の軸でもあり IfCond の配列でもあるため、名前だけでは判別できない。
//   一覧には入れず、filter オブジェクトの中の anyOf だけ checkFilterObject で別に見る
// - `eachFilter` は TargetFilter の配列。配列の要素を1つずつ照らす
const FILTER_FIELD_NAMES = new Set([
    // 対象選択の絞り込みそのもの
    "filter", "subjectFilter", "partnerFilter", "cardFilter", "kourinCardFilter",
    // 条件の「いる」系
    "ownSpiritMatches", "opponentSpiritMatches", "anySideSpiritMatches", "battleOpponentMatches",
    // globalConstraint／aura の絞り込み
    "ownBattler", "uTriggerHitting",
    // IfCond の絞り込み
    "self", "blockedAttacker", "lastBuffed", "lastTargetMatches",
    // count（EffectCounter／AuraCounter）の絞り込み軸
    "ownSpirits", "opponentSpirits", "ownFieldCards", "ownFieldCostTotal", "lastVanished", "ownSpiritsMatching", "distinctNameSpirits", "ownDistinctNameSpirits",
    // そのほかの絞り込み欄
    "target", "source", "from", "braveFilter", "eachFilter", "exhaustOpponentOne", "exhaustAnyOne", "returnOpponentOne", "exhaustOwnOne",
    "opponentFilter", "targetFilter", "per",
    // reviveOnDestroy の when の絞り込み（値は ResolvedTargetFilter。F14）
    "killerFilter",
])

// battleLockWhileBattling（globalConstraint）の role の取りうる値（server/src/types/globalConstraint.ts）
const BATTLE_LOCK_ROLES = new Set(["attacker", "blocker", "either"])

function checkFilterObject(
    cardId: string,
    effectId: string,
    field: string,
    filter: Record<string, unknown>,
    add: (cardId: string, message: string) => void,
): void {
    for (const key of Object.keys(filter)) {
        if (field === "lastVanished" && key === "hadSoulCore") continue
        if (field === "filter" && key === "piercesTenshinOnly") continue // destroyGrandwalker 形②専用の軸（TargetFilter ではない。型検査が置き場所を縛る）
        if (!VALID_FILTER_KEYS.has(key)) {
            add(cardId, `${effectId} の ${field} に未知の軸 "${key}" がある（TargetFilter に無いキーは無言で無視される）`)
        }
    }
    // filter の中の anyOf は TargetFilter の配列。IfCond の anyOf（条件の配列）と名前が同じため
    // 再帰の一覧には入れず、ここでだけ要素の軸も見る
    const anyOf = filter["anyOf"]
    if (Array.isArray(anyOf)) {
        for (const el of anyOf) {
            if (el && typeof el === "object") checkFilterObject(cardId, effectId, `${field}.anyOf`, el as Record<string, unknown>, add)
        }
    }
}

// 効果データを再帰でたどり、FILTER_FIELD_NAMES に載る欄の軸名をすべて VALID_FILTER_KEYS と照らす。
// 従来は場所ごとに個別の関数が同じ検査をしていたが、ここに一本化した（各関数の旧軸・存在チェックは残す）。
// battleLockWhileBattling の role の値もここで見る（型は "attacker" | "blocker" | "either"）。
function checkFilterAxes(
    cardId: string,
    node: unknown,
    add: (cardId: string, message: string) => void,
): void {
    const walk = (node: unknown, effectId: string): void => {
        if (!node || typeof node !== "object") return
        if (Array.isArray(node)) {
            for (const x of node) walk(x, effectId)
            return
        }
        const obj = node as Record<string, unknown>
        if (typeof obj["id"] === "string" && typeof obj["kind"] === "string") effectId = obj["id"]
        if (obj["type"] === "battleLockWhileBattling") {
            const role = obj["role"]
            if (typeof role !== "string" || !BATTLE_LOCK_ROLES.has(role)) {
                add(cardId, `${effectId} の battleLockWhileBattling の role が "${String(role)}"（"attacker" | "blocker" | "either" のみ。型と違う値は無言で無視される）`)
            }
        }
        if (obj["kind"] === "kourin") {
            // 印刷された《煌臨》は soul・onto・filter・window 全部必須（KOURIN.md §4.5）。
            // filter.kinds で重ねる先を決める書き方はやめた（onto が正）
            const filter = obj["filter"] as Record<string, unknown> | undefined
            const window_ = obj["window"] as Record<string, unknown> | undefined
            const windowOk =
                !!window_ &&
                (window_["timing"] === "main"
                    ? window_["phase"] === "main" && window_["turn"] === "own"
                    : typeof window_["phase"] === "string" &&
                      ["own", "opponent", "both"].includes(String(window_["turn"])) &&
                      ["flash", "stepStart"].includes(String(window_["timing"])))
            const from = obj["from"]
            const fromOk =
                Array.isArray(from) &&
                from.length > 0 &&
                from.every((z) => z === "hand" || z === "tegamoto" || z === "trash") &&
                new Set(from).size === from.length
            const soul = obj["soul"]
            const soulOk =
                obj["kourinKind"] === "super"
                    ? !!soul && typeof soul === "object" && "toOwnSpirit" in soul && typeof (soul as Record<string, unknown>)["toOwnSpirit"] === "object"
                    : ["trash", "exclude"].includes(String(soul))
            const bad =
                !soulOk ||
                !["spirit", "ultimate", "spiritOrUltimate"].includes(String(obj["onto"])) ||
                !filter || typeof filter !== "object" || "kinds" in filter ||
                !windowOk ||
                !fromOk ||
                "alsoFromTegamoto" in obj
            if (bad) add(cardId, `${effectId} の kourin の soul/onto/filter/window/from の形が不正（全部必須。filter.kinds・alsoFromTegamoto は書かない。KOURIN.md §4.5）`)
        }
        if (obj["kind"] === "trashReturnOnNameSummoned") {
            const on = obj["on"]
            const onOk =
                Array.isArray(on) &&
                on.length > 0 &&
                on.every((v) => v === "summoned" || v === "kourin") &&
                new Set(on).size === on.length
            if (!onOk) add(cardId, `${effectId} の trashReturnOnNameSummoned の on が不正（"summoned" | "kourin" の非空配列が必須）`)
        }
        if (obj["kind"] === "kourinOntoGrant") {
            const grant = obj["grant"] as Record<string, unknown> | undefined
            const phaseTurn = grant?.["phaseTurn"] as Record<string, unknown> | string | undefined
            const allowTiming = grant?.["allowTiming"]
            const phaseTurnOk =
                phaseTurn === "any" ||
                (typeof phaseTurn === "object" &&
                    phaseTurn !== null &&
                    typeof phaseTurn["phase"] === "string" &&
                    ["own", "opponent", "both"].includes(String(phaseTurn["turn"])))
            const bad =
                !grant ||
                !["nexus", "self", "restrictCard", "ignoreCondition", "fieldMagic", "ownAllNormalCorePay"].includes(String(grant["onto"])) ||
                // ignoreCondition（F6）は cardFilter 必須（制限なしも {}）で filter は書かない。
                // fieldMagic（F3435-11）は requireReserveCore: true 必須で filter/cardFilter は書かない。他は filter 必須
                (grant["onto"] === "ignoreCondition"
                    ? grant["filter"] !== undefined || typeof grant["cardFilter"] !== "object" || grant["cardFilter"] === null
                    : grant["onto"] === "fieldMagic"
                      ? grant["requireReserveCore"] !== true || grant["filter"] !== undefined || grant["cardFilter"] !== undefined
                      : typeof grant["filter"] !== "object" || grant["filter"] === null || grant["cardFilter"] !== undefined) ||
                // onto:"self" は phaseTurn / minCores / conditionIgnoreWhen 全部必須（制限なしも "any" / 0 / null）。
                // allowTiming は onto:"self" かつ phaseTurn !== "any" のときだけ "main" | "flash" 可（F0911-10）。
                // onto:"ownAllNormalCorePay" は phaseTurn 必須で minCores/conditionIgnoreWhen/allowTiming 不可（F0911-2）
                (grant["onto"] === "self"
                    ? !phaseTurnOk ||
                      typeof grant["minCores"] !== "number" ||
                      (grant["minCores"] as number) < 0 ||
                      !(
                          grant["conditionIgnoreWhen"] === null ||
                          (typeof grant["conditionIgnoreWhen"] === "object" && grant["conditionIgnoreWhen"] !== null)
                      ) ||
                      (allowTiming !== undefined &&
                          (phaseTurn === "any" || (allowTiming !== "main" && allowTiming !== "flash")))
                    : grant["onto"] === "ownAllNormalCorePay"
                      ? !phaseTurnOk ||
                        grant["minCores"] !== undefined ||
                        grant["conditionIgnoreWhen"] !== undefined ||
                        allowTiming !== undefined
                      : grant["phaseTurn"] !== undefined ||
                        grant["minCores"] !== undefined ||
                        grant["conditionIgnoreWhen"] !== undefined ||
                        allowTiming !== undefined)
            if (bad) add(cardId, `${effectId} の kourinOntoGrant の grant の形が不正（KOURIN.md §4.2）`)
        }
        if (obj["kind"] === "kourinSoulByHandDiscard") {
            const phaseTurn = obj["phaseTurn"] as Record<string, unknown> | undefined
            const bad =
                !phaseTurn || typeof phaseTurn["phase"] !== "string" ||
                !["own", "opponent", "both"].includes(String(phaseTurn["turn"])) ||
                typeof obj["discardCount"] !== "number" || (obj["discardCount"] as number) < 1
            if (bad) add(cardId, `${effectId} の kourinSoulByHandDiscard の phaseTurn/discardCount の形が不正（必須。BS43-002）`)
        }
        if (obj["kind"] === "kourinSoulToLife") {
            // 【煌封印】（F5）は phaseTurn 必須（KOURIN.md §6）
            const phaseTurn = obj["phaseTurn"] as Record<string, unknown> | undefined
            const bad =
                !phaseTurn || typeof phaseTurn["phase"] !== "string" ||
                !["own", "opponent", "both"].includes(String(phaseTurn["turn"]))
            if (bad) add(cardId, `${effectId} の kourinSoulToLife の phaseTurn の形が不正（必須。KOURIN.md §6）`)
        }
        if (obj["kind"] === "kourinConditionReplace") {
            const bad =
                typeof obj["cardPick"] !== "object" || obj["cardPick"] === null ||
                typeof obj["condition"] !== "object" || obj["condition"] === null
            if (bad) add(cardId, `${effectId} の kourinConditionReplace の cardPick/condition の形が不正（必須）`)
        }
        if (obj["kind"] === "immunityGrant") {
            // 破壊耐性は by 必須（F17）。マジック・バウンスに by は書けない
            const bad =
                obj["against"] === "destroy"
                    ? !["opponent", "any"].includes(String(obj["by"]))
                    : obj["by"] !== undefined
            if (bad) add(cardId, `${effectId} の immunityGrant の by の形が不正（against:"destroy" は by:"opponent"|"any" 必須、他は書かない。F17）`)
            // F48-18：phaseTurn と turn は同時に書けない
            if (obj["phaseTurn"] !== undefined && obj["turn"] !== undefined) {
                add(cardId, `${effectId} の immunityGrant は phaseTurn と turn を同時に書けない（F48-18）`)
            }
            if (obj["turn"] !== undefined && obj["turn"] !== "own" && obj["turn"] !== "opponent") {
                add(cardId, `${effectId} の immunityGrant の turn は "own" | "opponent" のみ（F48-18）`)
            }
        }
        if (obj["type"] === "timedEffect" && obj["duration"] === "game") {
            // 「ゲーム中」はプレイヤーへの記録（F33。noFuuinForPid）と個体への回復不可（P17-EXG03）に対応
            const content = obj["content"]
            const bad = !Array.isArray(content) || content.length === 0 ||
                !content.every((c) => c && typeof c === "object" && ((c as Record<string, unknown>)["type"] === "playerRule" || (c as Record<string, unknown>)["type"] === "cantRefresh"))
            if (bad) add(cardId, `${effectId} の timedEffect duration:"game" の content が playerRule / cantRefresh だけではない（F33）`)
        }
        if (obj["kind"] === "kourinTargetCostAs") {
            const costAs = obj["costAs"] as Record<string, unknown> | undefined
            const cost = costAs?.["cost"] as Record<string, unknown> | undefined
            const phaseTurn = costAs?.["phaseTurn"] as Record<string, unknown> | null | undefined
            const bad =
                !costAs ||
                // cost は {set:N} か {add:N} のどちらか一方だけ（#2007 u08）
                !cost || typeof cost !== "object" ||
                !((typeof cost["set"] === "number" && cost["add"] === undefined) ||
                    (typeof cost["add"] === "number" && cost["set"] === undefined)) ||
                !["self", "ownAll"].includes(String(costAs["target"])) ||
                // targetFilter は ownAll だけに必須（制限なしも {}）。self には書かない
                (costAs["target"] === "ownAll") !== (typeof costAs["targetFilter"] === "object" && costAs["targetFilter"] !== null) ||
                typeof costAs["kourinCardFilter"] !== "object" || costAs["kourinCardFilter"] === null ||
                !(phaseTurn === null || (typeof phaseTurn === "object" && phaseTurn !== null &&
                    typeof phaseTurn["phase"] === "string" &&
                    ["own", "opponent", "both"].includes(String(phaseTurn["turn"])))) ||
                typeof costAs["whileAttacking"] !== "boolean" ||
                costAs["kourinCardColors"] !== undefined
            if (bad) add(cardId, `${effectId} の kourinTargetCostAs の costAs の形が不正（KOURIN.md §4.3）`)
        }
        if ("kourinStack" in obj) {
            // reviveOnDestroy.cost のその回の重ね方は全部書く（KOURIN.md §4.5）
            const mode = obj["kourinStack"] as Record<string, unknown> | undefined
            const cond = mode?.["condition"]
            const bad =
                !mode ||
                !["hand", "tegamoto", "trash", "revealed"].includes(String(mode["from"])) ||
                !["asPrinted", "life", "keep", "treatAsPlaced"].includes(String(mode["soul"])) ||
                !(cond === "asPrinted" || cond === "ignore" ||
                    (typeof cond === "object" && cond !== null && typeof (cond as Record<string, unknown>)["replace"] === "object")) ||
                !["asPrinted", "byEffect", "stepStart"].includes(String(mode["timing"]))
            if (bad) add(cardId, `${effectId} の cost.kourinStack の形が不正（from/soul/condition/timing を全部書く。KOURIN.md §4.5）`)
        }
        if (obj["type"] === "moveKourinOrigin") {
            const src = obj["source"] as Record<string, unknown> | undefined
            const dest = obj["dest"] as Record<string, unknown> | undefined
            const validCount = (c: Record<string, unknown> | undefined): boolean =>
                !!c &&
                ["exact", "upTo", "all", "any"].includes(String(c["kind"])) &&
                !((c["kind"] === "exact" || c["kind"] === "upTo") && (typeof c["count"] !== "number" || (c["count"] as number) < 1))
            const validHost = (h: unknown): boolean =>
                h === "self" ||
                h === "eventTarget" ||
                (typeof h === "object" && h !== null && (
                    (typeof (h as Record<string, unknown>)["choose"] === "object" && (h as Record<string, unknown>)["choose"] !== null) ||
                    (typeof (h as Record<string, unknown>)["spread"] === "object" && (h as Record<string, unknown>)["spread"] !== null)
                ))
            let bad = true
            if (src && dest) {
                if (src["from"] === "kourinOrigin") {
                    bad =
                        !["self", "ownAll", "anyField", "eventTarget"].includes(String(src["host"])) ||
                        typeof src["pick"] !== "object" || src["pick"] === null ||
                        !["choose", "top", "bottom"].includes(String(src["position"])) ||
                        !validCount(src["count"] as Record<string, unknown> | undefined) ||
                        !["trash", "hand", "deckBottom", "tegamoto", "summonFree", "summon", "kourinOrigin"].includes(String(dest["to"])) ||
                        (dest["to"] === "deckBottom" && dest["order"] !== "choose") ||
                        (dest["to"] === "summonFree" && (typeof dest["exhausted"] !== "boolean" || typeof dest["skipOnSummon"] !== "boolean")) ||
                        (dest["to"] === "summon" && (!isValidEffectPay(dest["pay"]) || typeof dest["exhausted"] !== "boolean" || typeof dest["skipOnSummon"] !== "boolean")) ||
                        (dest["to"] === "kourinOrigin" && !validHost(dest["host"]))
                } else if (src["from"] === "self" || src["from"] === "eventTarget") {
                    bad = dest["to"] !== "kourinOrigin" || !validHost(dest["host"])
                } else if (src["from"] === "field") {
                    const kinds = src["kinds"]
                    bad =
                        !Array.isArray(kinds) || kinds.length === 0 || !kinds.every((k) => k === "spirit" || k === "nexus") ||
                        typeof src["filter"] !== "object" || src["filter"] === null ||
                        !validCount(src["count"] as Record<string, unknown> | undefined) ||
                        dest["to"] !== "kourinOrigin" || !validHost(dest["host"])
                } else if (Array.isArray(src["from"])) {
                    const zones = src["from"]
                    bad =
                        zones.length === 0 || !zones.every((z) => z === "hand" || z === "trash") ||
                        typeof src["pick"] !== "object" || src["pick"] === null ||
                        !validCount(src["count"] as Record<string, unknown> | undefined) ||
                        dest["to"] !== "kourinOrigin" || !validHost(dest["host"])
                } else if (src["from"] === "revealed" || src["from"] === "milled") {
                    bad =
                        typeof src["pick"] !== "object" || src["pick"] === null ||
                        !validCount(src["count"] as Record<string, unknown> | undefined) ||
                        dest["to"] !== "kourinOrigin" || !validHost(dest["host"])
                } else if (src["from"] === "deckTop") {
                    bad =
                        typeof src["fillTo"] !== "number" || (src["fillTo"] as number) < 1 ||
                        dest["to"] !== "kourinOrigin" || !validHost(dest["host"])
                }
            }
            if (bad) add(cardId, `${effectId} の moveKourinOrigin の source/dest の形が不正（N1 の判別共用体と違う値は無言で不発になる）`)
        }
        if (obj["type"] === "kourinByEffect") {
            const cardSpec = obj["card"]
            const targetSpec = obj["target"]
            const soulSpec = obj["soul"]
            const condSpec = obj["condition"]
            const validCard =
                cardSpec === "thisCard" ||
                (typeof cardSpec === "object" && cardSpec !== null &&
                    Array.isArray((cardSpec as Record<string, unknown>)["from"]) &&
                    ((cardSpec as Record<string, unknown>)["from"] as unknown[]).length > 0 &&
                    ((cardSpec as Record<string, unknown>)["from"] as unknown[]).every((z) => z === "hand" || z === "trash" || z === "tegamoto") &&
                    typeof (cardSpec as Record<string, unknown>)["pick"] === "object" &&
                    (cardSpec as Record<string, unknown>)["pick"] !== null)
            const validTarget =
                targetSpec === "self" || targetSpec === "eventTarget" || targetSpec === "lastSummoned" ||
                (typeof targetSpec === "object" && targetSpec !== null &&
                    typeof (targetSpec as Record<string, unknown>)["choose"] === "object" &&
                    (targetSpec as Record<string, unknown>)["choose"] !== null)
            const validSoul = soulSpec === "asPrinted" || soulSpec === "life" || soulSpec === "keep" || soulSpec === "treatAsPlaced"
            const validCond =
                condSpec === "asPrinted" || condSpec === "ignore" ||
                (typeof condSpec === "object" && condSpec !== null &&
                    typeof (condSpec as Record<string, unknown>)["replace"] === "object" &&
                    (condSpec as Record<string, unknown>)["replace"] !== null)
            if (!validCard || !validTarget || !validSoul || !validCond) {
                add(cardId, `${effectId} の kourinByEffect の形が不正（KOURIN.md §7.2）`)
            }
        }
        for (const [key, value] of Object.entries(obj)) {
            // moveKourinOrigin・coresToOpponentReserveGoToTrash の source は TargetFilter ではないので照らさない
            if ((obj["type"] === "moveKourinOrigin" || obj["type"] === "coresToOpponentReserveGoToTrash") && key === "source") {
                walk(value, effectId)
                continue
            }
            // fieldEvent(opponentSpiritReturned) の source は { kind: "self" | "ownSpirit" | "any" } の判別共用体なので別枠で照らす
            if (obj["kind"] === "fieldEvent" && obj["event"] === "opponentSpiritReturned" && key === "source") {
                if (!value || typeof value !== "object" || Array.isArray(value)) {
                    add(cardId, `${effectId} の source は { kind: "self" | "ownSpirit" | "any" } で書く`)
                } else {
                    const srcObj = value as Record<string, unknown>
                    const keys = Object.keys(srcObj)
                    if (keys.length !== 1 || keys[0] !== "kind" || (srcObj["kind"] !== "self" && srcObj["kind"] !== "ownSpirit" && srcObj["kind"] !== "any")) {
                        add(cardId, `${effectId} の source は { kind: "self" }・{ kind: "ownSpirit" }・{ kind: "any" } のみ`)
                    }
                }
                continue
            }
            // kourinByEffect の target は "self" | "eventTarget" | "lastSummoned" | { choose: ResolvedTargetFilter }。
            // { choose } の中身だけを TargetFilter として照らす
            if (obj["type"] === "kourinByEffect" && key === "target") {
                if (value && typeof value === "object" && !Array.isArray(value)) {
                    const choose = (value as Record<string, unknown>)["choose"]
                    if (choose && typeof choose === "object" && !Array.isArray(choose)) {
                        checkFilterObject(cardId, effectId, "target.choose", choose as Record<string, unknown>, add)
                    }
                }
                continue
            }
            // activateBurstIgnoringCondition の filter は CardPick（TargetFilter ではない）なので照らさない
            // （ownTrashCards と同じ扱い。BS28-040-1 の filter:{cardType:"magic"} が誤検出される）。
            // openedBy (by:"sourceDeckOpen") / onMilledFromDeck (by:"source") の source も DeckEffectSourceFilter なので別枠で照らす
            const isDeckSourceFilter =
                key === "source" &&
                ((obj["kind"] === "openedBy" && obj["by"] === "sourceDeckOpen") ||
                    (obj["kind"] === "onMilledFromDeck" && obj["by"] === "source"))
            if (isDeckSourceFilter && value && typeof value === "object" && !Array.isArray(value)) {
                const validSingleKeys = new Set(["side", "color", "onlyColor", "cardType", "family", "familyAll", "cardName", "cardNameIncludes", "grandwalkerNameIncludes", "grandwalkerSkillName", "nexusKind"])
                const srcObj = value as Record<string, unknown>
                if ("anyOf" in srcObj) {
                    for (const k of Object.keys(srcObj)) {
                        if (k !== "anyOf") add(cardId, `${effectId} の source に anyOf と併用できない軸 "${k}" がある`)
                    }
                    if (!Array.isArray(srcObj["anyOf"]) || srcObj["anyOf"].length === 0) {
                        add(cardId, `${effectId} の source.anyOf は1件以上の配列にする`)
                    } else {
                        for (const sub of srcObj["anyOf"]) {
                            if (!sub || typeof sub !== "object" || Array.isArray(sub)) {
                                add(cardId, `${effectId} の source.anyOf の要素がオブジェクトではない`)
                                continue
                            }
                            for (const k of Object.keys(sub as Record<string, unknown>)) {
                                if (!validSingleKeys.has(k)) {
                                    add(cardId, `${effectId} の source.anyOf に未知の軸 "${k}" がある（DeckEffectSourceFilter に無いキー）`)
                                }
                            }
                        }
                    }
                } else {
                    for (const k of Object.keys(srcObj)) {
                        if (!validSingleKeys.has(k)) {
                            add(cardId, `${effectId} の source に未知の軸 "${k}" がある（DeckEffectSourceFilter に無いキー）`)
                        }
                    }
                }
            } else if (FILTER_FIELD_NAMES.has(key) && !(obj["type"] === "activateBurstIgnoringCondition" && key === "filter") && !(obj["type"] === "invokeFieldMagicEffect" && key === "filter") && !(obj["type"] === "bpMinus" && key === "per") && !(obj["kind"] === "symbolWhenSummoningSelf" && key === "target") && !(key === "from" && "perTarget" in obj && "stayKinds" in obj)) {
                if (value && typeof value === "object" && !Array.isArray(value)) {
                    checkFilterObject(cardId, effectId, key, value as Record<string, unknown>, add)
                } else if (Array.isArray(value)) {
                    for (const el of value) {
                        if (el && typeof el === "object") checkFilterObject(cardId, effectId, key, el as Record<string, unknown>, add)
                    }
                }
            }
            walk(value, effectId)
        }
    }
    walk(node, cardId)
}

function checkTargetFilters(
    cardId: string,
    actions: { type?: unknown }[],
    add: (cardId: string, message: string) => void,
): void {
    for (const a of actions) {
        if (typeof a.type !== "string") continue
        const entry = a as Record<string, unknown>

        if (a.type === "timedEffect" && entry["all"] !== true && entry["whileEntry"] === undefined && entry["target"] !== "lastTargets" && Array.isArray(entry["content"])) {
            const kinds = (entry["content"] as { type?: string }[]).map((c) => c.type)
            const oneOnly = ["symbolAdd", "symbolSet", "cost", "symbolLoss"]
            if (!kinds.includes("bp") && kinds.some((k) => oneOnly.includes(k!)) && kinds.some((k) => !oneOnly.includes(k!))) {
                add(cardId, `timedEffect の content に ${kinds.join("・")} を並べると、シンボル・コスト以外が消える（BS44-X09 で判明）。2つに分け、後ろは filter:{lastTarget:true} で同じ対象にする`)
            }
        }
        if (a.type === "destroy" && entry["side"] === "both" && entry["nexus"] !== "only") {
            add(cardId, 'destroy の side:"both" はネクサス専用（スピリットは相手側しか破壊されない。BS34-X06 で発生）。お互いのスピリットは anySide:true で書く')
        }
        if (FILTER_ACTIONS.has(a.type)) {
            for (const f of LEGACY_FILTER_FIELDS) {
                // nexus:"only" の levelFilter は表示レベルで判定する別軸（filter.level とは別）
                if (f in entry && !(f === "levelFilter" && entry["nexus"] === "only")) {
                    add(
                        cardId,
                        `${a.type} に旧フィールド ${f} がある（第2段階で filter へ移行済み。normalizeFilter は filter しか見ないため絞り込みが無言で消える）`,
                    )
                }
            }
        }

        const filter = entry["filter"]
        if (filter === undefined) continue
        if (a.type === "destroyGrandwalker" && filter === null) continue
        if (typeof filter !== "object" || filter === null || Array.isArray(filter)) {
            add(cardId, `${a.type} の filter がオブジェクトでない`)
            continue
        }
        // 未知の軸の検査は checkFilterAxes に一本化した。ここは部分対応の軸だけを見る
        const allowed = PARTIAL_FILTER_ACTIONS[a.type]
        if (allowed) {
            for (const key of Object.keys(filter)) {
                if (!allowed.includes(key) && cardId.startsWith("26")) {
                    add(
                        cardId,
                        `${a.type} の filter の軸 "${key}" はこのアクションが見ない（対応は ${allowed.join(" / ")} のみ）`,
                    )
                }
            }
        }
    }
}

// ブロックまわりの制約（unblockableBy・canBlockWhileRested・noRestWhenBlocking）は絞り込みを filter 1本で持つ。
// 旧軸名は型が効かない JSON に書いても無言で無視され、制約が広く（または狭く）効くので落とす
const LEGACY_BLOCK_CONSTRAINT_FIELDS: Record<string, string[]> = {
    noRestWhenBlocking: [],
    unblockableBy: ["colorFilter", "keywordFilter", "keywordFilterAbsent", "familyFilterAbsent", "levelFilter", "maxCores", "maxCost", "costIn", "costNot", "maxBp", "nonVanilla", "costAtMostAttacker", "levelAtMostAttacker"],
    canBlockWhileRested: ["targetMaxCost", "targetKeywordExclude", "targetMaxBp", "targetCombinedOnly"],
    noRestWhenBlockingColor: [], noRestWhenBlockingCost: [], noRestWhenBlockingWithoutKeyword: [],
}

const RETIRED_REFRESH_TYPES = new Set(["noRefreshByAnyEffect", "noRefreshByNexusOrMagic", "noSpiritRefresh", "nexusesCantRefresh", "opponentCombinedCantRefresh", "skipRefresh"])
const REMOVED_LIFE_GUARD_TYPES = new Set(["noLifeDamageByCost", "noLifeDamageByCostForPid", "lifeFloorForPid", "lifeDamageMaxForPid", "lifeDamagePerSpiritPerTurn", "ownLifeDamageCapPerSourcePerTurn", "lifeImmuneForPid", "ownLifeImmuneToSpiritEffects"])
const REMOVED_CORE_PROTECT_TYPES = new Set(["coresCantBeRemoved", "coresImmovableByOpponent", "coresCantBeRemovedByOpponent", "coresCantBeRemovedAll", "battlingCoresProtected", "blockerCoresProtected"])

function checkBlockConstraints(cardId: string, node: unknown, add: (cardId: string, message: string) => void): void {
    if (!node || typeof node !== "object") return
    if (Array.isArray(node)) {
        for (const x of node) checkBlockConstraints(cardId, x, add)
        return
    }
    const obj = node as Record<string, unknown>
    const t = obj["type"]
    if (t === "noBounceByEffect" || t === "allSpiritsCantBounce") add(cardId, `${t} は廃止（cantBounce{by,to,target} に統合済み）`)
    if (typeof t === "string" && RETIRED_REFRESH_TYPES.has(t)) add(cardId, `${t} は廃止（cantRefresh{by,side,cardType,target,effectSource} に統合済み）`)
    if (t === "noDeckMillInMain" || t === "noDeckMillByOpponent" || t === "noDeckMillForPid" || t === "noDeckMillByOpponentForPid") add(cardId, `${t} は廃止（noDeckMill{side・by}・phase に統合済み）`)
    if (typeof t === "string" && REMOVED_LIFE_GUARD_TYPES.has(t)) add(cardId, `${t} は廃止（lifeGuard に統合済み。無言で無視される）`)
    if (t === "ownLifeFloor" && obj["costSelfToTrash"] !== true) add(cardId, "ownLifeFloor は costSelfToTrash 版だけ（下限1の無条件版は lifeGuard{side:\"own\", floor} に統合済み）")
    if (typeof t === "string" && REMOVED_CORE_PROTECT_TYPES.has(t)) add(cardId, `${t} は廃止（coresProtected に統合済み。無言で無視される）`)
    if (typeof t === "string" && t in LEGACY_BLOCK_CONSTRAINT_FIELDS) {
        if (t.startsWith("noRestWhenBlocking") && t !== "noRestWhenBlocking") add(cardId, `${t} は廃止（noRestWhenBlocking{filter} に統合済み）`)
        for (const f of LEGACY_BLOCK_CONSTRAINT_FIELDS[t]!) if (f in obj) add(cardId, `${t} に旧軸 ${f} がある（filter に統合済み。無言で無視される）`)
    }
    // filter の未知の軸の検査は checkFilterAxes に一本化した
    if (t === "noRestWhenBlocking" && (typeof obj["filter"] !== "object" || obj["filter"] === null)) add(cardId, "noRestWhenBlocking に filter が無い")
    for (const v of Object.values(obj)) checkBlockConstraints(cardId, v, add)
}

// 付与・コア系の制約（constraintGrant・braveImmuneGrant・coreFloorByCost）も絞り込みは filter 1本。
// constraintGrant の keywordFilter は【激突】などラベル系の見方が変わるため BS07-X25 の1件だけ残している
const LEGACY_GRANT_FIELDS: Record<string, string[]> = {
    constraintGrant: ["familyFilter", "colorFilter", "vanillaFilter", "minSymbols", "symbolCount", "nameIncludes", "costFilter", "combinedFilter", "teamFilter", "restedOnly", "summonedBy", "summonedThisTurnOnly", "minLevel"],
    braveImmuneGrant: ["colorFilter", "keywordFilter"],
    coreFloorByCost: ["colorFilter"],
}

function checkGrantFilters(cardId: string, node: unknown, add: (cardId: string, message: string) => void): void {
    if (!node || typeof node !== "object") return
    if (Array.isArray(node)) {
        for (const x of node) checkGrantFilters(cardId, x, add)
        return
    }
    const obj = node as Record<string, unknown>
    const name = (obj["kind"] === "constraintGrant" || obj["kind"] === "braveImmuneGrant") ? obj["kind"] : obj["type"] === "coreFloorByCost" ? "coreFloorByCost" : undefined
    if (typeof name === "string" && name in LEGACY_GRANT_FIELDS) {
        for (const f of LEGACY_GRANT_FIELDS[name]!) if (f in obj) add(cardId, `${name} に旧軸 ${f} がある（filter に統合済み。無言で無視される）`)
        if (name === "constraintGrant" && "keywordFilter" in obj && obj["keywordFilter"] !== "clash") add(cardId, "constraintGrant に旧軸 keywordFilter がある（filter.keyword に統合済み。【激突】だけ例外）")
        // filter の未知の軸の検査は checkFilterAxes に一本化した
    }
    for (const v of Object.values(obj)) checkGrantFilters(cardId, v, add)
}

// fieldEvent の主語・相手役の絞り込みは subjectFilter／partnerFilter に寄せた。旧軸名は型が効かない JSON に書いても無言で無視される。
// 主語が selfOverride を持たないイベントだけ、旧軸が残る（colorFilter＝ownNexusDestroyed／familyFilter・nameIncludes＝ownTensho／costFilter＝ownSpiritSummoned の印刷コスト）
const LEGACY_FIELD_EVENT_AXES: Record<string, string[]> = {
    keywordFilter: [], subjectKeywordFilter: [], maxBp: [], vanillaOnly: [], symbolCount: [], subjectCombined: [], subjectMaxCores: [],
    subjectMaxCost: [], subjectHasTrigger: [], subjectMinSymbols: [], excludeSelfSubject: [], excludeSelfAsEventTarget: [], targetColorFilter: [],
    colorFilter: ["ownNexusDestroyed"], familyFilter: ["ownTensho"], nameIncludes: ["ownTensho"], costFilter: ["ownSpiritSummoned"],
}

function checkFieldEventSubjects(cardId: string, node: unknown, add: (cardId: string, message: string) => void): void {
    if (!node || typeof node !== "object") return
    if (Array.isArray(node)) {
        for (const x of node) checkFieldEventSubjects(cardId, x, add)
        return
    }
    const obj = node as Record<string, unknown>
    if (obj["kind"] === "fieldEvent") {
        for (const [axis, events] of Object.entries(LEGACY_FIELD_EVENT_AXES)) {
            if (axis in obj && !events.includes(String(obj["event"]))) add(cardId, `fieldEvent(${String(obj["event"])}) に旧軸 ${axis} がある（subjectFilter／partnerFilter に統合済み。無言で無視される）`)
        }
        // stackedPick は《煌臨》の2イベント専用（他のイベントでは重ねたカードが渡らず無言で不発になる。#1914）
        if ("stackedPick" in obj && obj["event"] !== "ownKourinStacking" && obj["event"] !== "ownKourinStacked") add(cardId, `fieldEvent(${String(obj["event"])}) に stackedPick がある（ownKourinStacking／ownKourinStacked 専用）`)
        if ("placedMagicPick" in obj && obj["event"] !== "ownFieldMagicPlaced") add(cardId, `fieldEvent(${String(obj["event"])}) に placedMagicPick がある（ownFieldMagicPlaced 専用）`)
        if ("alsoOnVanishByOpponent" in obj) {
            if (obj["event"] !== "ownSpiritDestroyed" && obj["event"] !== "ownNexusDestroyed") {
                add(cardId, `fieldEvent(${String(obj["event"])}) に alsoOnVanishByOpponent がある（ownSpiritDestroyed／ownNexusDestroyed 専用）`)
            } else if (obj["byOpponentOnly"] !== true && obj["byOpponentEffectOnly"] !== true) {
                add(cardId, `fieldEvent(${String(obj["event"])}) の alsoOnVanishByOpponent は byOpponentOnly または byOpponentEffectOnly と併用しないと読まれない`)
            }
        }
        if ("alsoOnReturnByOpponent" in obj) {
            if (obj["event"] !== "ownSpiritDestroyed") {
                add(cardId, `fieldEvent(${String(obj["event"])}) に alsoOnReturnByOpponent がある（ownSpiritDestroyed 専用）`)
            } else if (obj["byOpponentOnly"] !== true && obj["byOpponentEffectOnly"] !== true) {
                add(cardId, `fieldEvent(${String(obj["event"])}) の alsoOnReturnByOpponent は byOpponentOnly または byOpponentEffectOnly と併用しないと読まれない`)
            }
        }
        // subjectFilter／partnerFilter の未知の軸の検査は checkFilterAxes に一本化した
        for (const name of ["subjectFilter", "partnerFilter"]) {
            const f = obj[name]
            if (f === undefined) continue
            if (typeof f !== "object" || f === null || Array.isArray(f)) add(cardId, `fieldEvent の ${name} がオブジェクトでない`)
        }
    }
    for (const v of Object.values(obj)) checkFieldEventSubjects(cardId, v, add)
}

// 条件の「いる」系とバトル相手は ownSpiritMatches／battleOpponentMatches に、reviveOnDestroy の絞り込みは filter に寄せた。
// 旧軸名は型が効かない JSON に書いても無言で無視される。【激突】の keywordFilter だけ filter.keyword に寄せていない（matchesTarget が付与を見ないため）
const LEGACY_CONDITION_AXES = ["ownFieldHasColorSpirit", "ownFieldHasKeyword", "ownFieldHasCombinedSpirit", "battleOpponentCombined", "battleOpponentHasKeyword"]
const LEGACY_REVIVE_AXES = ["colorFilter", "familyFilter", "vanillaFilter", "minBp", "minCost", "nameIncludes", "combinedOnly", "blockingOnly"]
const LEGACY_FIELD_EVENT_CONDITION_AXES = ["targetMaxBp", "targetMaxCostOfEventTarget", "targetKeywordExclude"]

function checkConditionFilters(cardId: string, node: unknown, add: (cardId: string, message: string) => void): void {
    if (!node || typeof node !== "object") return
    if (Array.isArray(node)) {
        for (const x of node) checkConditionFilters(cardId, x, add)
        return
    }
    const obj = node as Record<string, unknown>
    for (const axis of LEGACY_CONDITION_AXES) if (axis in obj) add(cardId, `条件に旧軸 ${axis} がある（ownSpiritMatches／battleOpponentMatches に統合済み。無言で無視される）`)
    // ownSpiritMatches／battleOpponentMatches の未知の軸の検査は checkFilterAxes に一本化した
    for (const name of ["ownSpiritMatches", "battleOpponentMatches"]) {
        const f = obj[name]
        if (f === undefined) continue
        if (typeof f !== "object" || f === null || Array.isArray(f)) add(cardId, `条件の ${name} がオブジェクトでない`)
    }
    if (obj["kind"] === "reviveOnDestroy") {
        for (const axis of LEGACY_REVIVE_AXES) if (axis in obj) add(cardId, `reviveOnDestroy に旧軸 ${axis} がある（filter に統合済み。無言で無視される）`)
        if ("keywordFilter" in obj && obj["keywordFilter"] !== "clash") add(cardId, "reviveOnDestroy に旧軸 keywordFilter がある（filter.keyword に統合済み。【激突】だけ例外）")
        // filter の未知の軸の検査は checkFilterAxes に一本化した
        const f = obj["filter"]
        if (f !== undefined && (typeof f !== "object" || f === null || Array.isArray(f))) add(cardId, "reviveOnDestroy の filter がオブジェクトでない")
    }
    if (obj["kind"] === "fieldEvent" && typeof obj["condition"] === "object" && obj["condition"] !== null) {
        for (const axis of LEGACY_FIELD_EVENT_CONDITION_AXES) if (axis in (obj["condition"] as object)) add(cardId, `fieldEvent の condition に旧軸 ${axis} がある（partnerFilter に統合済み。無言で無視される）`)
    }
    for (const v of Object.values(obj)) checkConditionFilters(cardId, v, add)
}

// pay の cost/then は判定表（PAYABLE_TYPES）にある type しか実際には解決できない
// （actions/pay.ts の CHECKERS に無い type は canPayResolve が false を返し不発になる）。
// カードデータの段階で落とす
function checkPayActions(cardId: string, node: unknown, add: (cardId: string, message: string) => void, levels?: { level: number }[]): void {
    if (!node || typeof node !== "object") return
    if (Array.isArray(node)) {
        for (const x of node) checkPayActions(cardId, x, add, levels)
        return
    }
    const obj = node as Record<string, unknown>
    if (obj["type"] === "summon" && obj["from"] === "hand" && "chooseEach" in obj) add(cardId, "summon{from:\"hand\"} に実行時専用の内部欄 chooseEach が書かれている（カードデータには書かない）")
    if ("sourceKeepLevel" in obj) {
        const lv = obj["sourceKeepLevel"]
        if (typeof lv !== "number" || !Number.isInteger(lv) || lv < 1) add(cardId, "sourceKeepLevel は1以上の整数で書く")
        else if (levels !== undefined && !levels.some((l) => l.level === lv)) add(cardId, `sourceKeepLevel ${lv} はこのカードに無い Lv（下限が無言で効かなくなる）`)
        if ("reserveOnly" in obj) add(cardId, "sourceKeepLevel と reserveOnly は併用できない（reserveOnly が勝ち、下限が無言で消える）")
    }
    if (obj["kind"] === "symbolFix" && "symbols" in obj) {
        // 多色配列固定（BS35 F12）：空配列・単色系や写し系との併用をデータ段階で閉じる
        const syms = obj["symbols"]
        const validColors = new Set(["red", "purple", "green", "white", "yellow", "blue", "ultimate"])
        if (!Array.isArray(syms) || syms.length === 0 || !syms.every((c) => typeof c === "string" && validColors.has(c))) {
            add(cardId, "symbolFix の symbols は6色またはultimateの非空配列で書く")
        }
        for (const k of ["color", "count", "copyFromSource", "designatedColorOnSummon"]) {
            if (k in obj) add(cardId, `symbolFix の symbols と ${k} は併用できない`)
        }
    }
    if (obj["kind"] === "symbolFix" && "designatedColorOnSummon" in obj) {
        // 指定色シンボル（BSC29-014）は召喚の軽減の間だけの形。組み合わせをデータ段階で閉じる
        if (obj["summonReductionOnly"] !== true) add(cardId, "symbolFix の designatedColorOnSummon は summonReductionOnly と併用する")
        if (typeof obj["summonedPick"] !== "object" || obj["summonedPick"] === null) add(cardId, "symbolFix の designatedColorOnSummon には summonedPick が要る（どの召喚で指定するか）")
        if ("color" in obj) add(cardId, "symbolFix の designatedColorOnSummon と color は併用できない（指定色が勝ち、color が無言で消える）")
        if (typeof obj["count"] !== "number" || !Number.isInteger(obj["count"]) || obj["count"] < 1) add(cardId, "symbolFix の designatedColorOnSummon には count（1以上の整数）が要る")
    }
    if (obj["type"] === "removeCores" && typeof obj["soulCore"] === "object" && obj["soulCore"] !== null) {
        // soulCore は判別共用体（#1608）。書けない組み合わせをデータ段階で落とす
        const sc = obj["soulCore"] as Record<string, unknown>
        const to = typeof obj["to"] === "string" ? obj["to"] : "reserve"
        if ("nonSoulTo" in sc) {
            if (sc["nonSoulTo"] === to) add(cardId, "removeCores の soulCore.nonSoulTo が to と同じ（振り替えにならない）")
            if (to !== "reserve" && to !== "trash") add(cardId, "removeCores の soulCore.nonSoulTo は to が reserve／trash のときだけ（[ソウルコア]の行き先がボイド／ライフにはできない）")
        }
        if ("exclude" in sc && "nonSoulTo" in sc) add(cardId, "removeCores の soulCore に exclude と nonSoulTo の両方がある（判別共用体のどちらか一方）")
    }
    if (obj["type"] === "moveCards" && obj["from"] === "revealed" && "all" in obj) {
        add(cardId, 'moveCards from:"revealed" の「残りすべて」は count:"all" と書く（all:true は読まれず、残りのカードが黙って消える）')
    }
    if (obj["type"] === "simultaneous") {
        const members = Array.isArray(obj["actions"]) ? (obj["actions"] as Record<string, unknown>[]) : []
        const suppressed = members.filter((m) => JSON.stringify(m).includes('"suppressOwnEffects"') || JSON.stringify(m).includes('"suppressOnDestroy"'))
        if (suppressed.length > 0 && !members.every((m) => (m["type"] === "destroy" || (m["type"] === "destroyGrandwalker" && m["all"] === true)) && m["suppressOwnEffects"] === true)) {
            add(cardId, "simultaneous の suppressOwnEffects は、全メンバーが destroy で suppressOwnEffects:true のときだけ効く（一部だけ・色つき・if の中は黙って無視される）")
        }
        for (const k of ["choosing", "chosenIds", "memberChosen", "choosingMember"]) if (k in obj) add(cardId, `simultaneous に実行時専用の内部欄 ${k} が書かれている（カードデータには書かない）`)
    }
    if (obj["type"] === "directAttack") {
        for (const k of ["designatedId", "confirmed"]) if (k in obj) add(cardId, `directAttack に実行時専用の内部欄 ${k} が書かれている（カードデータには書かない）`)
    }
    if (obj["type"] === "moveSoulCore") {
        // 置き先の種別は destKind だけが表す（filter.kinds はネクサスを spirit 側に読むため併記禁止。#1620）
        const needsDest = obj["to"] === "instance" && obj["target"] !== "self"
        if (needsDest && obj["destKind"] !== "spirit" && obj["destKind"] !== "spiritOrNexus")
            add(cardId, 'moveSoulCore to:"instance"（target:"self" 以外）は destKind: "spirit" | "spiritOrNexus" が必須（置き先の種別を効果文どおりに書く）')
        if (!needsDest && "destKind" in obj) add(cardId, 'moveSoulCore の destKind は to:"instance"（target:"self" 以外）だけに書く')
        const f = obj["filter"] as Record<string, unknown> | undefined
        if (f && typeof f === "object" && "kinds" in f) add(cardId, "moveSoulCore の filter に kinds は書けない（置き先の種別は destKind。kinds はネクサスを spirit 側に読む）")
    }
    if (obj["type"] === "coreRemove") add(cardId, "coreRemove は廃止（removeCores に統合済み。docs/design/CORE_UNIFY_REMOVE.md §3）")
    if (obj["kind"] === "step" && "cost" in obj) add(cardId, "step に cost が書かれている（廃止済み。「〜することで」は pay で書く）")
    if (obj["type"] === "pay") {
        if ("confirmed" in obj) add(cardId, "pay に実行時専用の内部欄 confirmed が書かれている（カードデータには書かない）")
        if ("onceRevert" in obj) add(cardId, "pay に実行時専用の内部欄 onceRevert が書かれている（カードデータには書かない）")
        if ("eventTargetId" in obj) add(cardId, "pay に実行時専用の内部欄 eventTargetId が書かれている（カードデータには書かない）")
        for (const side of ["cost", "then"] as const) {
            const t = (obj[side] as { type?: unknown } | undefined)?.type
            if (typeof t !== "string" || !VALID_PAY_TYPES.has(t)) {
                add(cardId, `pay の ${side} に判定表に無い type "${String(t)}" がある（不発になる。対応は ${[...VALID_PAY_TYPES].join(" / ")} のみ）`)
            }
        }
    }
    for (const v of Object.values(obj)) checkPayActions(cardId, v, add, levels)
}

// 起動能力の pay は共有判定（shared/rules/payResolve.ts）でボタンとサーバーが同じ答えを出す（#1529 PR2）。
// cost/then の type が共有範囲外、または Board で読めない形（記録・相手の手札内容・countCounter 等）を
// 起動 pay に書いたらここで落とす（範囲外を true で素通りさせない）。chooseActionMode の中の pay も見る
function checkActivatedPaySharedRange(card: CardData, allCards: CardData[], add: (cardId: string, message: string) => void): void {
    const pays: Extract<EffectAction, { type: "pay" }>[] = []
    const walk = (node: unknown): void => {
        if (!node || typeof node !== "object") return
        if (Array.isArray(node)) {
            for (const x of node) walk(x)
            return
        }
        const obj = node as Record<string, unknown>
        if (obj["type"] === "pay") pays.push(node as Extract<EffectAction, { type: "pay" }>)
        for (const v of Object.values(obj)) walk(v)
    }
    for (const e of card.effects) {
        if (e.kind === "activated") walk(e.action)
    }
    for (const pay of pays) {
        const reason = activatedPayUnsupportedReason(pay)
        if (reason !== null) add(card.cardId, reason)
        // 召喚候補の召喚条件カウンタが共有で数えられない形だと、ボタンとサーバーで答えが割れる。
        // 候補になりうるカード（系統・名前・チームの絞りを通るもの）にそういう条件があれば落とす
        const summons: Extract<EffectAction, { type: "summon"; from: "hand" }>[] = []
        const collect = (node: unknown): void => {
            if (!node || typeof node !== "object") return
            if (Array.isArray(node)) {
                for (const x of node) collect(x)
                return
            }
            const obj = node as Record<string, unknown>
            if (obj["type"] === "summon" && obj["from"] === "hand") summons.push(node as Extract<EffectAction, { type: "summon"; from: "hand" }>)
            for (const v of Object.values(obj)) collect(v)
        }
        collect(pay.then)
        for (const summon of summons) {
            const families = summon.familyFilter === undefined ? undefined : [summon.familyFilter].flat()
            const names = summon.nameIncludes === undefined ? undefined : [summon.nameIncludes].flat()
            const pick = summon.pick as { name?: string; family?: string | string[]; team?: string | string[]; cardType?: string | string[] } | undefined
            const pickFamilies = pick?.family === undefined ? undefined : [pick.family].flat()
            const pickTeams = pick?.team === undefined ? undefined : [pick.team].flat()
            for (const cand of allCards) {
                if (cand.summonCondition === undefined) continue
                if (families !== undefined && !families.some((f) => cand.family.includes(f))) continue
                if (names !== undefined && !names.some((n) => cand.name.includes(n))) continue
                if (pick?.name !== undefined && cand.name !== pick.name) continue
                if (pickFamilies !== undefined && !pickFamilies.some((f) => cand.family.includes(f))) continue
                if (pickTeams !== undefined && !pickTeams.some((t) => (cand.team ?? []).includes(t))) continue
                let unsupported = false
                const scanCond = (node: unknown): void => {
                    if (!node || typeof node !== "object") return
                    if (Array.isArray(node)) {
                        for (const x of node) scanCond(x)
                        return
                    }
                    const obj = node as Record<string, unknown>
                    if ("count" in obj && !summonConditionCounterSupported(obj["count"] as never)) unsupported = true
                    for (const v of Object.values(obj)) scanCond(v)
                }
                scanCond(cand.summonCondition)
                if (unsupported) {
                    add(card.cardId, `起動 pay の召喚候補 ${cand.cardId} の召喚条件に共有判定で数えられないカウンタがある（#1529）`)
                }
            }
        }
    }
}

// timedEffect の BP の「〜1体につき」は判定のたびに共有層で数え直す。共有層で数えられない数え方は
// 実行時に解決時固定へ落ちるので、可変のつもりで書いたものはここで落とす（固定にしたいなら countOnce を書く）。
// "uTriggerHits" は例外：Uトリガーの解決時に withUTriggerHits が amount へ畳んで置くので、
// 置かれた記録に amountCounter は残らない（BS30-046-2）
function checkTimedCounters(cardId: string, node: unknown, add: (cardId: string, message: string) => void): void {
    if (!node || typeof node !== "object") return
    if (Array.isArray(node)) {
        for (const x of node) checkTimedCounters(cardId, x, add)
        return
    }
    const obj = node as Record<string, unknown>
    if (obj["type"] === "timedEffect") {
        const contents = (obj["content"] as Record<string, unknown>[] | undefined) ?? []
        if (contents.some((c) => c["type"] === "symbolAddFromOwn") && (obj["target"] !== "self" || obj["all"] === true || contents.length !== 1)) {
            add(cardId, "timedEffect の symbolAddFromOwn は target:\"self\" で、content はそれ1つだけにする（ハンドラはこの形しか解決しない）")
        }
        for (const c of contents) {
            const counter = c["amountCounter"] as EffectCounter | undefined
            if (c["type"] === "bp" && counter !== undefined && counter !== "uTriggerHits" && counter !== "imajinPartnerBp" && c["countOnce"] !== true && !isAllowedRuleCounter(counter) && !(typeof counter === "object" && "lastTargetBp" in counter)) {
                add(cardId, `timedEffect の BP の数え方 ${JSON.stringify(counter)} は共有層で数え直せない（shared/rules.ts の countAuraCounter に足すか、countOnce を書く）`)
            }
        }
    }
    for (const v of Object.values(obj)) checkTimedCounters(cardId, v, add)
}


// 起導（BS32）・煌起導（BS43-039。起導扱いはしない Q6948）の検査。
// - via:"kido" はセット中のSバーストを発動させる形（from:"set"）だけ。then を持つときは
//   thenLevels（後続が発揮できる発生源のLv）がエントリの levels と一致すること（Q952・Q954）。
//   煌起導は via を付けず thenLevels だけ書く（後続のLv判定は同じ）。
// - if の条件 burstActivatedVia は、バースト効果の解決前に withBurstActivatedVia が降りる範囲
//   （burst エントリの action の sequence／simultaneous／if／chooseActionMode の中）だけに書ける。
//   範囲外（pay の then 等）に書くと起導で発動しても黙って偽になるので落とす
function checkKidoEffects(c: CardData, add: (cardId: string, message: string) => void): void {
    for (const e of c.effects as { id?: string; kind?: string; levels?: unknown; action?: unknown }[]) {
        const walkActivate = (node: unknown): void => {
            if (!node || typeof node !== "object") return
            if (Array.isArray(node)) { for (const x of node) walkActivate(x); return }
            const obj = node as Record<string, unknown>
            if (obj["type"] === "activateBurstIgnoringCondition" && ("via" in obj || "thenLevels" in obj)) {
                if ("via" in obj && obj["via"] !== "kido") add(c.cardId, `${e.id ?? e.kind} の activateBurstIgnoringCondition の via は "kido" だけ`)
                if (obj["from"] !== "set") add(c.cardId, `${e.id ?? e.kind} の via:"kido"／thenLevels は from:"set" だけ（セット中のSバーストだけ発動できる。Q950）`)
                if ("then" in obj) {
                    const levels = Array.isArray(e.levels) ? e.levels : null
                    const thenLevels = obj["thenLevels"]
                    if (!Array.isArray(thenLevels) || levels === null || thenLevels.length !== levels.length || thenLevels.some((lv, i) => lv !== levels[i])) {
                        add(c.cardId, `${e.id ?? e.kind} の thenLevels がエントリの levels と一致しない（後続「そのバースト発動後、〜」の発生源判定。Q952・Q954）`)
                    }
                } else if ("thenLevels" in obj) {
                    add(c.cardId, `${e.id ?? e.kind} の activateBurstIgnoringCondition に then が無いのに thenLevels がある`)
                }
            }
            for (const v of Object.values(obj)) walkActivate(v)
        }
        walkActivate(e)
        const walkVia = (node: unknown, allowed: boolean): void => {
            if (!node || typeof node !== "object") return
            if (Array.isArray(node)) { for (const x of node) walkVia(x, allowed); return }
            const obj = node as Record<string, unknown>
            if ("burstActivatedVia" in obj && !allowed) {
                add(c.cardId, `${e.id ?? e.kind} の burstActivatedVia が withBurstActivatedVia の降りる範囲の外にある（burst の action の sequence／simultaneous／if／chooseActionMode の中だけ。範囲外は黙って偽になる）`)
            }
            if ("burstActivatedFromHand" in obj && !allowed) {
                add(c.cardId, `${e.id ?? e.kind} の burstActivatedFromHand が withBurstActivatedFromHand の降りる範囲の外にある（burst の action の sequence／simultaneous／if／chooseActionMode の中だけ。範囲外は黙って偽になる）`)
            }
            for (const [key, value] of Object.entries(obj)) {
                let child = false
                if (!allowed) {
                    child =
                        (e.kind === "burst" && obj === (e as unknown) && key === "action") ||
                        (e.kind === "fieldEvent" && (e as { event?: string }).event === "ownBurstActivated" && obj === (e as unknown) && key === "condition")
                } else if (obj["type"] === "sequence" || obj["type"] === "simultaneous") {
                    child = key === "actions"
                } else if (obj["type"] === "if") {
                    child = key === "cond" || key === "then" || key === "else"
                } else if (obj["type"] === "chooseActionMode") {
                    child = key === "modes"
                } else if (typeof obj["label"] === "string" && Array.isArray(obj["actions"])) {
                    child = key === "actions"
                } else if ("allOf" in obj || "anyOf" in obj) {
                    child = key === "allOf" || key === "anyOf"
                }
                walkVia(value, child)
            }
        }
        walkVia(e, false)
        const walkBurstDestroyed = (node: unknown, allowed: boolean): void => {
            if (!node || typeof node !== "object") return
            if (Array.isArray(node)) { for (const x of node) walkBurstDestroyed(x, allowed); return }
            const obj = node as Record<string, unknown>
            if ("burstDestroyed" in obj && !allowed) {
                add(c.cardId, `${e.id ?? e.kind} の burstDestroyed が withBurstDestroyed の降りる範囲の外にある（burst の condition または action の sequence／simultaneous／if／chooseActionMode の中だけ）`)
            }
            for (const [key, value] of Object.entries(obj)) {
                let child = false
                if (!allowed) {
                    child = e.kind === "burst" && obj === (e as unknown) && (key === "action" || key === "condition")
                } else if (obj["type"] === "sequence" || obj["type"] === "simultaneous") {
                    child = key === "actions"
                } else if (obj["type"] === "if") {
                    child = key === "cond" || key === "then" || key === "else"
                } else if (obj["type"] === "chooseActionMode") {
                    child = key === "modes"
                } else if (typeof obj["label"] === "string" && Array.isArray(obj["actions"])) {
                    child = key === "actions"
                } else if ("allOf" in obj || "anyOf" in obj) {
                    child = key === "allOf" || key === "anyOf"
                }
                walkBurstDestroyed(value, child)
            }
        }
        walkBurstDestroyed(e, false)
    }
}


// kind:"burst" の event はバースト条件として書ける出来事（BURST_EVENTS）だけ。
// 誘発側の名前（ownLifeLost 等）を書くと、バースト判定と一致せず無言で発動しなくなる
// （#1261 フォースクローク）。JSON は型検査（BurstEvent）を通らないのでここで落とす。
// 同じ集合を指す軸（byEvent／burstEvent／noBurstActivationByEvent の events）も一緒に見る
function checkBurstEventValues(c: CardData, add: (cardId: string, message: string) => void): void {
    const allowed = new Set<string>(BURST_EVENTS)
    const check = (where: string, value: unknown): void => {
        if (typeof value === "string" && !allowed.has(value)) {
            add(c.cardId, `${where} の "${value}" はバースト条件として書けない出来事（許可: ${BURST_EVENTS.join(" / ")}）`)
        }
    }
    const walk = (node: unknown): void => {
        if (Array.isArray(node)) {
            node.forEach(walk)
            return
        }
        if (node === null || typeof node !== "object") return
        const obj = node as Record<string, unknown>
        if (obj.kind === "burst") {
            check(`${String(obj.id ?? "burst")} の event`, obj.event)
            // event 専用軸（BURST_EVENT_AXES）を対象外の event に書くと、制限が無言で消える／
            // 一度も発動しなくなる。alsoOnVanishByOpponent は byOpponentEffectOnly の内側でしか
            // 読まれないため、単独で書くと死に軸になる
            if (typeof obj.event === "string" && allowed.has(obj.event)) {
                for (const [axis, events] of Object.entries(BURST_EVENT_AXES)) {
                    if (axis in obj && !(events as readonly string[]).includes(obj.event)) {
                        add(c.cardId, `${String(obj.id ?? "burst")} の ${axis} は event:"${obj.event}" には書けない（書けるのは ${events.join(" / ")} のみ。対象外では無言で無視される）`)
                    }
                }
            }
            if ("alsoOnVanishByOpponent" in obj && obj.byOpponentEffectOnly !== true) {
                add(c.cardId, `${String(obj.id ?? "burst")} の alsoOnVanishByOpponent は byOpponentEffectOnly と併用しないと読まれない（死に軸）`)
            }
        }
        if (obj.type === "noBurstActivation" && "byEvent" in obj) check("byEvent", obj.byEvent)
        if ("burstEvent" in obj) check("burstEvent", obj.burstEvent)
        if (obj.type === "noBurstActivationByEvent" && Array.isArray(obj.events)) {
            obj.events.forEach((v) => check("noBurstActivationByEvent の events", v))
        }
        Object.values(obj).forEach(walk)
    }
    walk(c.effects)
}

// キーワード付与の形（KEYWORD_GRANT_FORMS。shared/rules/level.ts）の検査。
// 付与はラベルを与えるだけなので、実挙動の置き場が素持ちカードの個別記述なのに
// ラベルだけ付与すると無言で発揮しない（#1274 クイン・メドゥークの【呪滅撃】）。
// paired は同じカードに実挙動のペア（effectGrant の granted.keywordBody 一致、
// keywordBody 無しの effectGrant、hyoheki の effectEntryGrant magicNegate）が要る。
// shinGekitotsu のペアは opponentMustBlock（shinGekitotsu:true）。
// 期間つき付与（timedContent の type:"keyword"）も同じ表で見る（形が違うものは
// TIMED_KEYWORD_GRANT_FORMS で上書き。kyoshu は期間付与だけ単独で効く）
function checkKeywordGrantForms(c: CardData, add: (cardId: string, message: string) => void): void {
    const effects = c.effects as unknown as Record<string, unknown>[]
    const hasPair = (keyword: string): boolean => {
        if (keyword === "shinGekitotsu") {
            let found = false
            const walk = (node: unknown): void => {
                if (Array.isArray(node)) {
                    node.forEach(walk)
                    return
                }
                if (node === null || typeof node !== "object") return
                const obj = node as Record<string, unknown>
                if (obj.type === "opponentMustBlock" && obj.shinGekitotsu === true) found = true
                if (obj.kind === "mustBlockGrant" && obj.shinGekitotsu === true) found = true
                Object.values(obj).forEach(walk)
            }
            walk(effects)
            return found
        }
        return effects.some((e) => {
            const granted = e.granted as Record<string, unknown> | undefined
            if (e.kind === "effectGrant") {
                return granted?.keywordBody === keyword || granted?.keywordBody === undefined
            }
            if (e.kind === "effectEntryGrant") {
                return keyword === "hyoheki" && granted?.kind === "magicNegate"
            }
            return false
        })
    }
    const check = (where: string, keyword: unknown, form: string | undefined): void => {
        if (typeof keyword !== "string") return
        if (form === undefined) {
            add(c.cardId, `${where} の keyword:"${keyword}" は KEYWORD_GRANT_FORMS に無い（実挙動の置き場を決めて分類すること）`)
            return
        }
        if (form === "labelOnly") {
            add(c.cardId, `${where} の keyword:"${keyword}" は参照専用で付与しても発揮しない（KEYWORD_GRANT_FORMS で labelOnly。実挙動をエンジン側判定かペア付与に寄せること）`)
            return
        }
        if (form === "paired" && !hasPair(keyword)) {
            add(c.cardId, `${where} の keyword:"${keyword}" は実挙動のペア（effectGrant の granted.keywordBody:"${keyword}" 等）が同じカードに無いと発揮しない（KEYWORD_GRANT_FORMS で paired）`)
        }
    }
    for (const e of effects) {
        if (e.kind === "keywordGrant") {
            check(`${String(e.id ?? "keywordGrant")}`, e.keyword, KEYWORD_GRANT_FORMS[e.keyword as keyof typeof KEYWORD_GRANT_FORMS])
        }
    }
    const walkTimed = (node: unknown): void => {
        if (Array.isArray(node)) {
            node.forEach(walkTimed)
            return
        }
        if (node === null || typeof node !== "object") return
        const obj = node as Record<string, unknown>
        if (obj.type === "keyword" && typeof obj.keyword === "string") {
            const kw = obj.keyword as keyof typeof KEYWORD_GRANT_FORMS
            check("timedContent keyword", obj.keyword, TIMED_KEYWORD_GRANT_FORMS[kw] ?? KEYWORD_GRANT_FORMS[kw])
        }
        Object.values(obj).forEach(walkTimed)
    }
    walkTimed(effects)
}

// kind:"keyword"／kind:"keywordGrant"／期間つき付与（timedContent type:"keyword"）の
// キーワード専用軸の検査（#1268 項目8）。対象外キーワードに専用軸を書くと読み手が読まず、
// 制限が無言で消える／必須軸の書き忘れで一度も発揮しない。許可表は型ファイル側
// （types/keyword.ts）が実体で、ここは突き合わせだけを行う
function checkKeywordEntryAxes(c: CardData, add: (cardId: string, message: string) => void): void {
    const checkAxes = (
        where: string,
        keyword: string,
        obj: Record<string, unknown>,
        common: readonly string[],
        spec: KeywordEntryAxes | undefined,
        tableHasKeyword: boolean,
    ): void => {
        if (!tableHasKeyword) {
            add(c.cardId, `${where} の keyword:"${keyword}" は専用軸の許可表（types/keyword.ts）に無い。実挙動の読み手を用意して表へ追加すること`)
            return
        }
        const allowed = new Set([...common, ...(spec?.axes ?? []), "id", "kind", "keyword", "levels", "type"])
        for (const key of Object.keys(obj)) {
            if (!allowed.has(key)) {
                add(c.cardId, `${where} の ${key} は keyword:"${keyword}" には書けない軸（読み手が読まず無言で無視される）`)
            }
        }
        for (const axis of spec?.required ?? []) {
            if (!(axis in obj)) add(c.cardId, `${where} は keyword:"${keyword}" に必須の ${axis} が無い（発揮しない）`)
        }
        for (const axis of spec?.requiredUnlessOutsideFieldOnly ?? []) {
            if (!(axis in obj) && obj.outsideFieldOnly !== true) {
                add(c.cardId, `${where} は keyword:"${keyword}" に必須の ${axis} が無い（outsideFieldOnly の宣言でない限り発揮しない）`)
            }
        }
        for (const group of spec?.exactlyOneOf ?? []) {
            const present = group.filter((axis) => axis in obj)
            if (present.length !== 1) {
                add(c.cardId, `${where} は keyword:"${keyword}" で ${group.join(" / ")} のちょうど1つを書くこと（現在: ${present.length === 0 ? "なし" : present.join(" + ")}）`)
            }
        }
        for (const [axis, needs] of Object.entries(spec?.requires ?? {})) {
            if (axis in obj && !(needs in obj)) {
                add(c.cardId, `${where} の ${axis} は ${needs} と併用しないと読まれない（死に軸）`)
            }
        }
        if (spec?.colorsFromValues && typeof obj.colorsFrom === "string" && !spec.colorsFromValues.includes(obj.colorsFrom)) {
            add(c.cardId, `${where} の colorsFrom:"${obj.colorsFrom}" は keyword:"${keyword}" では読まれない（書けるのは ${spec.colorsFromValues.join(" / ")} のみ）`)
        }
    }
    const walk = (node: unknown): void => {
        if (Array.isArray(node)) {
            node.forEach(walk)
            return
        }
        if (node === null || typeof node !== "object") return
        const obj = node as Record<string, unknown>
        if (obj.kind === "keyword" && typeof obj.keyword === "string") {
            const spec = KEYWORD_ENTRY_AXES[obj.keyword as keyof typeof KEYWORD_ENTRY_AXES]
            checkAxes(`${String(obj.id ?? "keyword")}（kind:"keyword"）`, obj.keyword, obj, KEYWORD_ENTRY_COMMON_AXES, spec, spec !== undefined)
        }
        if (obj.kind === "keywordGrant" && typeof obj.keyword === "string") {
            // 付与の形（ラベルだけで効くか）は KEYWORD_GRANT_FORMS の検査が見る。ここは軸だけ
            const spec = KEYWORD_GRANT_AXES[obj.keyword as keyof typeof KEYWORD_GRANT_AXES]
            const common = c.nexusKind === "grandwalker" ? [...KEYWORD_GRANT_COMMON_AXES, "ability"] : KEYWORD_GRANT_COMMON_AXES
            checkAxes(`${String(obj.id ?? "keywordGrant")}（kind:"keywordGrant"）`, obj.keyword, obj, common, spec, true)
        }
        if (obj.type === "keyword" && typeof obj.keyword === "string") {
            const spec = TIMED_KEYWORD_AXES[obj.keyword as keyof typeof TIMED_KEYWORD_AXES]
            checkAxes(`期間つき付与（type:"keyword"）`, obj.keyword, obj, [], spec, true)
        }
        Object.values(obj).forEach(walk)
    }
    walk(c.effects)
}

// kind:"reviveOnDestroy" の scope×軸の検査（#1268 項目10）。読み手（logic/revive.ts）は
// scope ごとに経路が分かれ、対象外 scope の軸は制限が無言で消えて発火する（fail-open）か
// 無視される。許可表は型ファイル側（types/effectDefRevive.ts）が実体
function checkReviveOnDestroyAxes(c: CardData, add: (cardId: string, message: string) => void): void {
    const walk = (node: unknown): void => {
        if (Array.isArray(node)) {
            node.forEach(walk)
            return
        }
        if (node === null || typeof node !== "object") return
        const obj = node as Record<string, unknown>
        if (obj.kind === "reviveOnDestroy") {
            const where = String(obj.id ?? "reviveOnDestroy")
            const scope = obj.scope as ReviveOnDestroyScope
            const scopeAxes = REVIVE_ON_DESTROY_SCOPE_AXES[scope]
            if (scopeAxes === undefined) {
                add(c.cardId, `${where} の scope:"${String(obj.scope)}" は未知の scope（読み手の経路が無い）`)
            } else {
                const allowed = new Set([...scopeAxes, "id", "kind", "ability", "levels", "scope", "when", "cost", "revived"])
                for (const key of Object.keys(obj)) {
                    if (!allowed.has(key)) {
                        add(c.cardId, `${where} の ${key} は scope:"${scope}" には書けない軸（読み手が読まず、制限が無言で消える／無視される）`)
                    }
                }
                // グループ復活の3形は併用しない（読み手は先に当たった形で解決する）
                const groupForms = ["perDestroyed", "pickMany", "reviveGroupAll"].filter((axis) => axis in obj)
                if (groupForms.length > 1) {
                    add(c.cardId, `${where} は ${groupForms.join(" + ")} を併用できない（同時破壊の扱いは1形だけ）`)
                }
                // まとめて残すときの支払いは revivePickMany.ts だけが払う。書けるコストはそこにあるものだけ（12-25 に手札の破棄が払われていなかった）
                if ("reviveGroupAll" in obj) {
                    const unpaid = Object.keys((obj.cost ?? {}) as Record<string, unknown>).filter((k) => k !== "opponentMillCount" && k !== "handDiscardOne" && k !== "fieldOrReserveOneToTrash" && k !== "exhaustSelf" && k !== "sourceCoresToTrash" && k !== "action")
                    if (unpaid.length > 0) add(c.cardId, `${where} の reviveGroupAll は cost の ${unpaid.join("・")} を払わない（revivePickMany.ts に支払いを足してから使う）`)
                }
                // alsoOnReturn は行き先の範囲を必須の値で書く（leave＝手札・手元・デッキ・除外、handOrDeck＝手札・デッキ、hand＝手札だけ。Q17032）
                if ("alsoOnReturn" in obj && obj.alsoOnReturn !== "leave" && obj.alsoOnReturn !== "handOrDeck" && obj.alsoOnReturn !== "hand") {
                    add(c.cardId, `${where} の alsoOnReturn は "leave" / "handOrDeck" / "hand" で書くこと（${JSON.stringify(obj.alsoOnReturn)}）`)
                }
                // F47-25：alsoVoidCoreToRevived は場に残る形だけ（手札・手元・バーストへ行く形では置く先が無い）
                if ("alsoVoidCoreToRevived" in obj) {
                    const revivedKeys = Object.keys((obj.revived ?? {}) as Record<string, unknown>)
                    if (!(revivedKeys.length === 1 && (revivedKeys[0] === "rested" || revivedKeys[0] === "keepState"))) {
                        add(c.cardId, `${where} の alsoVoidCoreToRevived は revived が {rested} / {keepState} のときだけ書ける`)
                    }
                    if (typeof obj.alsoVoidCoreToRevived !== "number" || obj.alsoVoidCoreToRevived < 1) {
                        add(c.cardId, `${where} の alsoVoidCoreToRevived は1以上の数で書くこと`)
                    }
                }
                if ("returnOnly" in obj && !("alsoOnReturn" in obj)) {
                    add(c.cardId, `${where} の returnOnly は alsoOnReturn と併用しないと読まれない（死に軸）`)
                }
                if ("onVanishByOpponent" in obj) {
                    const when = (obj.when ?? {}) as Record<string, unknown>
                    if (Object.keys(when).length > 0) {
                        add(c.cardId, `${where} の onVanishByOpponent は when を使わない（消滅の条件は相手の効果であることだけ）`)
                    }
                    if ("alsoOnVanishByOpponent" in obj) {
                        add(c.cardId, `${where} は onVanishByOpponent と alsoOnVanishByOpponent を併用できない`)
                    }
                    if ("thenOnlyOnVanishByOpponent" in obj) {
                        add(c.cardId, `${where} は onVanishByOpponent と thenOnlyOnVanishByOpponent を併用できない`)
                    }
                }
                if ("thenOnlyOnVanishByOpponent" in obj) {
                    if ("alsoOnVanishByOpponent" in obj) {
                        add(c.cardId, `${where} は thenOnlyOnVanishByOpponent と alsoOnVanishByOpponent を併用できない`)
                    }
                    if (!("then" in obj)) {
                        add(c.cardId, `${where} の thenOnlyOnVanishByOpponent は then と併用しないと読まれない（死に軸）`)
                    }
                }
                if ("thenOnlyIfSourceOnField" in obj && !("then" in obj)) {
                    add(c.cardId, `${where} の thenOnlyIfSourceOnField は then と併用しないと読まれない（死に軸）`)
                }
                // when の軸
                const when = (obj.when ?? {}) as Record<string, unknown>
                for (const key of Object.keys(when)) {
                    if (!(REVIVE_ON_DESTROY_WHEN_AXES as readonly string[]).includes(key)) {
                        add(c.cardId, `${where} の when.${key} は未知の軸（条件が無言で消える）`)
                    }
                }
                if ("opponentEffectSourceTypes" in when && !when.byOpponentEffect) {
                    add(c.cardId, `${where} の when.opponentEffectSourceTypes は byOpponentEffect と併用しないと読まれない（死に軸）`)
                }
                // revived の軸
                const revived = (obj.revived ?? {}) as Record<string, unknown>
                for (const key of Object.keys(revived)) {
                    if (!(REVIVE_ON_DESTROY_REVIVED_AXES as readonly string[]).includes(key)) {
                        add(c.cardId, `${where} の revived.${key} は未知の軸（無言で無視される）`)
                    }
                }
                if ("braveStay" in revived && !("toHand" in revived) && !("handOrDeckTop" in revived)) {
                    add(c.cardId, `${where} の revived.braveStay は toHand / handOrDeckTop と併用しないと読まれない（死に軸）`)
                }
                // cost の軸・併用
                const cost = (obj.cost ?? {}) as Record<string, unknown>
                const costKeys = Object.keys(cost)
                for (const key of costKeys) {
                    if (!(REVIVE_ON_DESTROY_COST_AXES as readonly string[]).includes(key) && !(key in REVIVE_ON_DESTROY_COST_MODIFIERS)) {
                        add(c.cardId, `${where} の cost.${key} は未知の軸（コストが無言で消える）`)
                    }
                }
                for (const [axis, needs] of Object.entries(REVIVE_ON_DESTROY_COST_MODIFIERS)) {
                    const requiredList = Array.isArray(needs) ? needs : [needs]
                    if (axis in cost && !requiredList.some((n) => n in cost)) {
                        add(c.cardId, `${where} の cost.${axis} は ${requiredList.map((n) => `cost.${n}`).join(" / ")} と併用しないと読まれない（死に軸）`)
                    }
                }
                if ("noOwnBurst" in cost && "denyBurstEffect" in cost) {
                    add(c.cardId, `${where} は cost.noOwnBurst と cost.denyBurstEffect を併用できない`)
                }
                if ("pickMany" in obj && "alsoFromTegamoto" in cost) {
                    add(c.cardId, `${where} は pickMany と cost.alsoFromTegamoto を併用できない`)
                }
                if ("exhaustOwnFamilyOne" in cost && "exhaustOwnSameFamilyOne" in cost) {
                    add(c.cardId, `${where} は cost.exhaustOwnFamilyOne と cost.exhaustOwnSameFamilyOne を併用できない（後者は無言で無視される）`)
                }
                // 本軸は最大1つ（exhaustOwn* の3表記は同じスロット）。applyCost は先頭の1つだけ払う
                const mainAxes = costKeys.filter((key) => (REVIVE_ON_DESTROY_COST_AXES as readonly string[]).includes(key))
                const slots = new Set(mainAxes.map((key) => (key.startsWith("exhaustOwn") ? "exhaustOwn*" : key)))
                if (slots.size > 1) {
                    add(c.cardId, `${where} の cost は本軸を1つだけ書くこと（現在: ${mainAxes.join(" + ")}。2つ目以降は払われない）`)
                }
                // alsoOnReturn 付きのコストは戻し経路（bounceStayChoice／bounceGate）で払える形だけ書ける。
                // 読まれない軸は「確認なしで戻る」無言の不発になる（#2398）
                if ("alsoOnReturn" in obj && mainAxes.length > 0) {
                    const axis = mainAxes[0]!
                    if (obj.optional === true && !(BOUNCE_STAY_COST_AXES as readonly string[]).includes(axis)) {
                        add(c.cardId, `${where} の cost.${axis} は alsoOnReturn の戻し経路で払えない（bounceStayChoice に判定・支払いを足し、BOUNCE_STAY_COST_AXES に入れること）`)
                    }
                    if (obj.optional !== true && axis !== "discardUnderOne") {
                        add(c.cardId, `${where} の cost.${axis} は optional でない alsoOnReturn の戻し経路で払えない（bounceGate は discardUnderOne だけ読む）`)
                    }
                }
                if (scope === "opponentAll" && costKeys.length > 0) {
                    add(c.cardId, `${where} は scope:"opponentAll" に cost を書けない（支払者が破壊された側になってしまう）`)
                }
                if (scope === "ownNexus") {
                    if (Object.keys(when).length > 0) {
                        add(c.cardId, `${where} は scope:"ownNexus" に when を書けない（固定実装で読まれない）`)
                    }
                    if (!(costKeys.length === 1 && costKeys[0] === "exhaustSelf")) {
                        add(c.cardId, `${where} は scope:"ownNexus" の cost が exhaustSelf のみでなければならない（発生源の疲労だけが読まれる）`)
                    }
                    if (!(Object.keys(revived).length === 1 && revived.rested === true)) {
                        add(c.cardId, `${where} は scope:"ownNexus" の revived が {rested:true} のみでなければならない（固定実装で疲労状態で残る）`)
                    }
                }
            }
        }
        Object.values(obj).forEach(walk)
    }
    walk(c.effects)
}

// ---- 「書けないものが書けてしまう」軸の検査（burst event の #1262 の横展開）----
// 型は絞れているのに JSON が型検査の外で、誤記が無言で不発になる軸を、
// 型側の宣言を正として突き合わせる。許可集合をここに手写しすると型の追加に追随できないため、
// 型ファイルから読む（VALID_FILTER_KEYS と同じ方式）

// 判別 union（ConstraintDef 等）の type リテラルを型ファイルから抽出する。
// 別ファイルの型をそのまま部品にする部材（CantRefreshDef 等）と Extract<...> は名前で引く
function unionTypeLiterals(file: string, typeName: string): Set<string> {
    const src = fs.readFileSync(path.resolve(__dirname, "..", file), "utf-8")
    const at = src.indexOf(`export type ${typeName} =`)
    if (at === -1) throw new Error(`validate-cards: ${file} に ${typeName} の宣言が見つかりません`)
    const rest = src.slice(at)
    const end = rest.indexOf("\nexport ", 1)
    const body = end === -1 ? rest : rest.slice(0, end)
    const out = new Set<string>([...body.matchAll(/\|\s*\(?\{\s*type:\s*"(\w+)"/g)].map((m) => m[1]!))
    if (/\|\s*CantRefreshDef\b/.test(body)) out.add("cantRefresh")
    if (/\|\s*LifeGuardDef\b/.test(body)) out.add("lifeGuard")
    for (const m of body.matchAll(/Extract<\w+,\s*\{\s*type:\s*"(\w+)"/g)) out.add(m[1]!)
    if (out.size === 0) throw new Error(`validate-cards: ${typeName} から type リテラルを抽出できませんでした`)
    return out
}

const VALID_CONSTRAINT_TYPES = unionTypeLiterals("server/src/types/constraintDef.ts", "ConstraintDef")
const VALID_GLOBAL_CONSTRAINT_TYPES = unionTypeLiterals("server/src/types/globalConstraint.ts", "GlobalConstraintDef")
const VALID_TIMED_CONTENT_TYPES = unionTypeLiterals("server/src/types/timedContent.ts", "TimedContent")
const VALID_PLAYER_RULE_TYPES = unionTypeLiterals("server/src/type.ts", "PlayerRuleDef")

// CardPick の軸名を型宣言から抽出する（入れ子の { min?: number } 等は軸ではないので深さ1だけ見る）
const VALID_PICK_KEYS = (() => {
    const src = fs.readFileSync(path.resolve(__dirname, "..", "server", "src", "types", "cardPick.ts"), "utf-8")
    const at = src.indexOf("export type CardPick = {")
    if (at === -1) throw new Error("validate-cards: types/cardPick.ts に CardPick の宣言が見つかりません")
    const body = src.slice(at)
    const out = new Set<string>()
    let depth = 0
    for (const m of body.matchAll(/([{}])|(\w+)\??:/g)) {
        if (m[1] === "{") depth++
        else if (m[1] === "}") {
            depth--
            if (depth === 0) break
        } else if (depth === 1) out.add(m[2]!)
    }
    if (out.size === 0) throw new Error("validate-cards: CardPick から軸名を抽出できませんでした")
    return out
})()

// CardPick を受け取る欄の名前（型の宣言から洗ったもの。filter は
// activateBurstIgnoringCondition のときだけ CardPick で、通常は TargetFilter）
const PICK_FIELD_NAMES = new Set([
    "pick", "picks", "milledPick", "magicPick", "changePick", "hitCardPick", "placedPick", "placedMagicPick", "stackedPick",
    "guardIfHitCard", "summonedPick", "destroySelfIf", "until",
    "last", "lastAll", "ownMagicUsedThisTurn", "uTriggerHitCard",
    "lastMilled", "ownTrashCards", "ownTrashDistinctNames", "ownTegamotoCards", "opponentTegamotoCards", "ownFieldMagics", "ownTrash", "selfKourinOrigins", "allFieldKourinOrigins",
])

function checkPickObject(
    cardId: string,
    effectId: string,
    field: string,
    pick: Record<string, unknown>,
    add: (cardId: string, message: string) => void,
): void {
    for (const key of Object.keys(pick)) {
        if (!VALID_PICK_KEYS.has(key)) {
            add(cardId, `${effectId} の ${field} に未知の軸 "${key}" がある（CardPick に無いキーは無言で無視され、絞り込みが消える）`)
        }
    }
    const checkEnum = (axis: string, allowed: Set<string>): void => {
        const v = pick[axis]
        if (v === undefined) return
        for (const x of Array.isArray(v) ? v : [v]) {
            if (typeof x !== "string" || !allowed.has(x)) {
                add(cardId, `${effectId} の ${field}.${axis} の "${String(x)}" は書けない値（読み手と一致せず、候補が無言で0枚になる）`)
            }
        }
    }
    checkEnum("cardType", VALID_TYPES)
    checkEnum("color", VALID_COLORS)
    checkEnum("keyword", VALID_KEYWORDS)
    checkEnum("keywordExclude", VALID_KEYWORDS)
    checkEnum("hasTrigger", VALID_TRIGGERS)
    // burstEvent は checkBurstEventValues が全位置で見る
    if (pick["declared"] !== undefined && pick["declared"] !== "match") {
        add(cardId, `${effectId} の ${field}.declared は "match" のみ（"${String(pick["declared"])}" は無言で無視される）`)
    }
    const cost = pick["cost"]
    if (cost !== undefined && typeof cost !== "number") {
        if (typeof cost !== "object" || cost === null || Array.isArray(cost)) {
            add(cardId, `${effectId} の ${field}.cost は数値か {min,max} のみ`)
        } else {
            for (const key of Object.keys(cost)) {
                if (key !== "min" && key !== "max") {
                    add(cardId, `${effectId} の ${field}.cost に未知の軸 "${key}" がある（matchesPick は min/max しか読まないため、コストの絞り込みが無言で消える）`)
                }
            }
        }
    }
    const minColors = pick["minColors"]
    if (minColors !== undefined) {
        if (typeof minColors !== "number" || !Number.isInteger(minColors) || minColors < 2 || minColors > 6) {
            add(cardId, `${effectId} の ${field}.minColors は2〜6の整数のみ（"${String(minColors)}" は色数下限として読めない）`)
        }
        if (pick["onlyColor"] !== undefined) add(cardId, `${effectId} の ${field} に minColors と onlyColor が両方ある（1色だけと2色以上は両立しない）`)
        if (Array.isArray(pick["allColors"]) && typeof minColors === "number" && minColors <= pick["allColors"].length) {
            add(cardId, `${effectId} の ${field}.minColors が allColors の色数以下で冗長（allColors だけで決まる）`)
        }
    }
    const anyOf = pick["anyOf"]
    if (Array.isArray(anyOf)) {
        for (const el of anyOf) {
            if (el && typeof el === "object") checkPickObject(cardId, effectId, `${field}.anyOf`, el as Record<string, unknown>, add)
        }
    }
}

// fieldEvent の event・内側判別子 type・CardPick の軸をまとめて照らす。
// 廃止 type のブラックリスト（checkBlockConstraints）は移行先を案内する役目で残し、
// そちらで案内済みの名前はここでは重ねて落とさない
const RETIRED_INNER_TYPES = new Set([
    ...RETIRED_REFRESH_TYPES, ...REMOVED_LIFE_GUARD_TYPES, ...REMOVED_CORE_PROTECT_TYPES,
    "noBounceByEffect", "allSpiritsCantBounce",
    "noDeckMillInMain", "noDeckMillByOpponent", "noDeckMillForPid", "noDeckMillByOpponentForPid",
    "noRestWhenBlockingColor", "noRestWhenBlockingCost", "noRestWhenBlockingWithoutKeyword",
])

function checkInnerDiscriminators(c: CardData, add: (cardId: string, message: string) => void): void {
    const checkType = (effectId: string, where: string, value: unknown, allowed: Set<string>): void => {
        if (typeof value !== "string" || !allowed.has(value)) {
            if (typeof value === "string" && RETIRED_INNER_TYPES.has(value)) return
            add(c.cardId, `${effectId} の ${where} の type "${String(value)}" は型に無い（読み手の分岐に当たらず、制約・内容が無言で消える）`)
        }
    }
    const walk = (node: unknown, effectId: string, parentKey?: string): void => {
        if (!node || typeof node !== "object") return
        if (Array.isArray(node)) {
            for (const x of node) walk(x, effectId, parentKey)
            return
        }
        const obj = node as Record<string, unknown>
        if (typeof obj["id"] === "string" && typeof obj["kind"] === "string") effectId = obj["id"]
        const kind = obj["kind"]
        if (kind === "fieldEvent") {
            const ev = obj["event"]
            if (typeof ev !== "string" || !(FIELD_EVENTS as readonly string[]).includes(ev)) {
                add(c.cardId, `${effectId} の fieldEvent の event "${String(ev)}" は FieldEvent に無い（発火点と一致せず、無言で一度も発火しない）`)
            }
        }
        if ((kind === "constraint" || kind === "constraintGrant") && obj["constraint"] && typeof obj["constraint"] === "object") {
            checkType(effectId, `${kind}.constraint`, (obj["constraint"] as Record<string, unknown>)["type"], VALID_CONSTRAINT_TYPES)
        }
        if (kind === "globalConstraint" && obj["constraint"] && typeof obj["constraint"] === "object") {
            const constraint = obj["constraint"] as Record<string, unknown>
            checkType(effectId, "globalConstraint.constraint", constraint["type"], VALID_GLOBAL_CONSTRAINT_TYPES)
            // keywordSummonPayRewrite（BSC33-052-1・CB07-048）：keywords は無償召喚の経路を持つ
            // onstage／friend／shinka／choshinka だけ（それ以外は読み手が無く無言で不発になる）、
            // pay は有償の EffectPay（"free" への書き換えは意味が無い）
            // coresProtected の onlyOpponentOfSource／armorChecked／includeNexuses：
            // 判別共用体の2枝（BSC32-003 と BSC35-020）以外の組み合わせを弾く
            if (constraint["type"] === "coresProtected" && (constraint["onlyOpponentOfSource"] !== undefined || constraint["armorChecked"] !== undefined || constraint["includeNexuses"] !== undefined || constraint["includeGrandwalkers"] !== undefined || constraint["excludeUltimates"] !== undefined || constraint["exceptKeywordNameContains"] !== undefined)) {
                const filter = constraint["filter"] as Record<string, unknown> | undefined
                const isBsc32Shape =
                    constraint["onlyOpponentOfSource"] === true &&
                    constraint["armorChecked"] === true &&
                    constraint["includeNexuses"] === undefined &&
                    constraint["side"] === "both" &&
                    constraint["exceptSoulCore"] === true &&
                    filter?.["rested"] === true &&
                    constraint["battle"] === undefined &&
                    constraint["by"] === undefined &&
                    constraint["leaveAtLeast"] === undefined
                const isCb12Shape =
                    constraint["armorChecked"] === true &&
                    constraint["side"] === "opponent" &&
                    constraint["exceptSoulCore"] === true &&
                    filter !== undefined &&
                    constraint["onlyOpponentOfSource"] === undefined &&
                    constraint["includeNexuses"] === undefined &&
                    constraint["includeGrandwalkers"] === undefined &&
                    constraint["exceptKeywordNameContains"] === undefined &&
                    constraint["battle"] === undefined &&
                    constraint["by"] === undefined &&
                    constraint["leaveAtLeast"] === undefined
                const isBsc35Shape =
                    constraint["includeNexuses"] === true &&
                    constraint["armorChecked"] === true &&
                    constraint["onlyOpponentOfSource"] === undefined &&
                    constraint["side"] === "both" &&
                    constraint["exceptSoulCore"] === true &&
                    filter === undefined &&
                    constraint["battle"] === undefined &&
                    constraint["by"] === undefined &&
                    constraint["leaveAtLeast"] === undefined
                const isBs49GwShape =
                    constraint["includeGrandwalkers"] === true &&
                    constraint["armorChecked"] === true &&
                    typeof constraint["exceptKeywordNameContains"] === "string" &&
                    constraint["exceptKeywordNameContains"].length > 0 &&
                    constraint["onlyOpponentOfSource"] === undefined &&
                    constraint["includeNexuses"] === undefined &&
                    constraint["side"] === "both" &&
                    constraint["exceptSoulCore"] === undefined &&
                    filter === undefined &&
                    constraint["battle"] === undefined &&
                    constraint["by"] === undefined &&
                    constraint["leaveAtLeast"] === undefined
                const isBs52Cp04Shape =
                    constraint["armorChecked"] === true &&
                    constraint["side"] === "both" &&
                    constraint["exceptSoulCore"] === undefined &&
                    filter === undefined &&
                    constraint["battle"] === undefined &&
                    constraint["onlyOpponentOfSource"] === undefined &&
                    constraint["includeNexuses"] === undefined &&
                    constraint["includeGrandwalkers"] === undefined &&
                    constraint["exceptKeywordNameContains"] === undefined &&
                    constraint["by"] === undefined &&
                    constraint["leaveAtLeast"] === undefined
                const isBs52Rv003Shape =
                    constraint["armorChecked"] === true &&
                    constraint["side"] === "opponent" &&
                    constraint["battle"] === "participants" &&
                    filter !== undefined &&
                    constraint["exceptSoulCore"] === undefined &&
                    constraint["onlyOpponentOfSource"] === undefined &&
                    constraint["includeNexuses"] === undefined &&
                    constraint["includeGrandwalkers"] === undefined &&
                    constraint["exceptKeywordNameContains"] === undefined &&
                    constraint["by"] === undefined &&
                    constraint["leaveAtLeast"] === undefined
                const isBs52062BShape =
                    constraint["side"] === "opponent" &&
                    constraint["includeGrandwalkers"] === true &&
                    constraint["excludeUltimates"] === true &&
                    constraint["armorChecked"] === true &&
                    constraint["exceptSoulCore"] === true &&
                    constraint["onlyOpponentOfSource"] === undefined &&
                    constraint["includeNexuses"] === undefined &&
                    constraint["exceptKeywordNameContains"] === undefined &&
                    filter === undefined &&
                    constraint["battle"] === undefined &&
                    constraint["by"] === undefined &&
                    constraint["leaveAtLeast"] === undefined
                if (!isBsc32Shape && !isBsc35Shape && !isBs49GwShape && !isCb12Shape && !isBs52Cp04Shape && !isBs52Rv003Shape && !isBs52062BShape) {
                    add(c.cardId, `${effectId} の coresProtected（armorChecked／onlyOpponentOfSource／includeNexuses／includeGrandwalkers／excludeUltimates）の軸の組み合わせが不正`)
                }
            }
            if (constraint["type"] === "refreshTrashCoreReturnMinus") {
                if (constraint["side"] !== "opponent" && constraint["side"] !== "both") {
                    add(c.cardId, `${effectId} の refreshTrashCoreReturnMinus.side は "opponent" | "both" が必須`)
                }
                if (typeof constraint["maxPerSource"] !== "number" || !Number.isInteger(constraint["maxPerSource"]) || (constraint["maxPerSource"] as number) < 1) {
                    add(c.cardId, `${effectId} の refreshTrashCoreReturnMinus.maxPerSource は1以上の整数が必須`)
                }
            }
            if (constraint["type"] === "keywordSummonPayRewrite") {
                const keywords = constraint["keywords"]
                if (!Array.isArray(keywords) || keywords.length === 0 || keywords.some((k) => k !== "onstage" && k !== "friend" && k !== "shinka" && k !== "choshinka") || new Set(keywords).size !== keywords.length) {
                    add(c.cardId, `${effectId} の keywordSummonPayRewrite.keywords は "onstage"／"friend"／"shinka"／"choshinka" の重複なし1件以上でなければならない（${JSON.stringify(keywords)}）`)
                }
                if (!isValidEffectPay(constraint["pay"]) || constraint["pay"] === "free") {
                    add(c.cardId, `${effectId} の keywordSummonPayRewrite.pay は有償の EffectPay でなければならない（${JSON.stringify(constraint["pay"])}）`)
                }
            }
            // destroyedVanishedToExcluded（BSC32-034-1）：kinds・side は必須で、onExcluded は
            // null（誘発なし）か side・minPrintedCost・action を全部書いた形だけ。
            // 省略すると「どちらの消滅/破壊か」「誘発があるか」が無言で変わる
            if (constraint["type"] === "destroyedVanishedToExcluded") {
                const kinds = constraint["kinds"]
                const validKind = (k: unknown): boolean => k === "spirit" || k === "ultimate" || k === "brave"
                if (!Array.isArray(kinds) || kinds.length === 0 || !kinds.every(validKind) || new Set(kinds).size !== kinds.length) {
                    add(c.cardId, `${effectId} の destroyedVanishedToExcluded.kinds は spirit/ultimate/brave の重複なし1件以上でなければならない（${JSON.stringify(kinds)}）`)
                }
                const validSide = (s: unknown): boolean => s === "both" || s === "own" || s === "opponent"
                if (!validSide(constraint["side"])) {
                    add(c.cardId, `${effectId} の destroyedVanishedToExcluded.side（"both" | "own" | "opponent"）が未指定または不正: ${JSON.stringify(constraint["side"])}`)
                }
                const onExcluded = constraint["onExcluded"]
                if (onExcluded !== null) {
                    const o = (typeof onExcluded === "object" && onExcluded !== null ? onExcluded : {}) as Record<string, unknown>
                    if (!validSide(o["side"]) || typeof o["minPrintedCost"] !== "number" || !Number.isInteger(o["minPrintedCost"]) || (o["minPrintedCost"] as number) < 0 || typeof o["action"] !== "object" || o["action"] === null) {
                        add(c.cardId, `${effectId} の destroyedVanishedToExcluded.onExcluded は null か side・minPrintedCost（0以上の整数）・action を全部書いた形でなければならない（${JSON.stringify(onExcluded)}）`)
                    }
                }
            }
        }
        // targetNegateByExhaust の pay（必須の区別）：self は bySourceTypes を書けず、
        // opponentSpirit は excludeName と bySourceTypes（重複なし1件以上）が必須
        if (kind === "targetNegateByExhaust") {
            const pay = obj["pay"] as Record<string, unknown> | undefined
            if (pay?.["kind"] === "self") {
                if (obj["bySourceTypes"] !== undefined || pay["excludeName"] !== undefined) {
                    add(c.cardId, `${effectId} の targetNegateByExhaust pay.kind:"self" には bySourceTypes／excludeName を書けない`)
                }
            } else if (pay?.["kind"] === "opponentSpirit") {
                const types = obj["bySourceTypes"]
                if (
                    typeof pay["excludeName"] !== "string" ||
                    pay["excludeName"] === "" ||
                    !Array.isArray(types) ||
                    types.length === 0 ||
                    types.some((t) => !["spirit", "ultimate", "brave", "nexus", "magic"].includes(t as string)) ||
                    new Set(types).size !== types.length
                ) {
                    add(c.cardId, `${effectId} の targetNegateByExhaust pay.kind:"opponentSpirit" には excludeName（空でない文字列）と bySourceTypes（カード種別の重複なし1件以上）が必須`)
                }
            } else {
                add(c.cardId, `${effectId} の targetNegateByExhaust.pay.kind は "self"／"opponentSpirit" のどちらかが必須（${JSON.stringify(pay)}）`)
            }
        }
        if (kind === "constraintSuppression") {
            checkType(effectId, "constraintSuppression.constraintType", obj["constraintType"], VALID_CONSTRAINT_TYPES)
        }
        if (obj["type"] === "directAttack" && obj["constraint"] && typeof obj["constraint"] === "object") {
            checkType(effectId, "directAttack.constraint", (obj["constraint"] as Record<string, unknown>)["type"], VALID_CONSTRAINT_TYPES)
        }
        // C-19（BSC33-X04）：repeatByGrandwalkerPay は型の判別共用体と同じ制限を JSON でも見る。
        // runtime 欄（repeatPaid 等）はカードデータに書けない。pay の cost 側にも書けない
        if (obj["type"] === "removeCores") {
            for (const runtimeKey of ["repeatPaid", "repeatPayPlan", "repeatPayRemaining", "repeatPayApplied", "spreadPlan", "spreadExec", "spreadRemaining"]) {
                if (obj[runtimeKey] !== undefined) {
                    add(c.cardId, `${effectId} の removeCores.${runtimeKey} は内部用（Runtime）でカードデータに書けない`)
                }
            }
            if (obj["repeatByGrandwalkerPay"] !== undefined) {
                const repeat = obj["repeatByGrandwalkerPay"] as Record<string, unknown>
                const pick = (repeat["pick"] ?? {}) as Record<string, unknown>
                if (obj["side"] !== "opponent" || JSON.stringify(obj["from"]) !== JSON.stringify(["spirit"]) || obj["to"] !== "reserve" || obj["target"] !== "spread" || typeof obj["count"] !== "number") {
                    add(c.cardId, `${effectId} の repeatByGrandwalkerPay は side:"opponent"・from:["spirit"]・to:"reserve"・target:"spread"・count:数値 の removeCores にだけ書ける`)
                }
                for (const banned of ["countCounter", "targetsCounter", "downTo", "targets", "declareBeforeRedirect", "anyMax", "leaveAtLeast", "chooser"]) {
                    if (obj[banned] !== undefined) add(c.cardId, `${effectId} の repeatByGrandwalkerPay と ${banned} は併用できない`)
                }
                if (pick["side"] !== "own" || !Array.isArray(pick["onlyColor"]) || pick["onlyColor"].length === 0 || repeat["to"] !== "void" || typeof repeat["max"] !== "number" || repeat["share"] !== "spread") {
                    add(c.cardId, `${effectId} の repeatByGrandwalkerPay は {pick:{side:"own",onlyColor:[色...]},to:"void",max:数値,share:"spread"} の形でなければならない`)
                }
            }
        }
        if (obj["type"] === "pay" && obj["cost"] && typeof obj["cost"] === "object" && (obj["cost"] as Record<string, unknown>)["repeatByGrandwalkerPay"] !== undefined) {
            add(c.cardId, `${effectId} の repeatByGrandwalkerPay は pay の cost 側に書けない（除去アクション自体に書く）`)
        }
        // C-20：leavingCoresPartial の leave/dest の組み合わせ（型の判別共用体と同じ）
        if (kind === "leavingCoresPartial") {
            const leave = obj["leave"]
            const dest = obj["dest"]
            if (!((leave === "destroyed" && dest === "void") || (leave === "deckBottom" && dest === "trash"))) {
                add(c.cardId, `${effectId} の leavingCoresPartial は leave:"destroyed"・dest:"void" か leave:"deckBottom"・dest:"trash" の組み合わせだけ書ける（leave:${String(leave)}・dest:${String(dest)}）`)
            }
            if (leave === "deckBottom" && obj["soulCore"] !== "countedLast" && obj["soulCore"] !== "reserve") {
                add(c.cardId, `${effectId} の leavingCoresPartial（deckBottom）には soulCore:"countedLast"|"reserve" が要る`)
            }
            if (leave === "destroyed" && obj["soulCore"] !== undefined) {
                add(c.cardId, `${effectId} の leavingCoresPartial（destroyed）に soulCore は書けない（ボイドへは行けない）`)
            }
            if (obj["scope"] !== "perSpirit" && obj["scope"] !== "perBatch") {
                add(c.cardId, `${effectId} の leavingCoresPartial.scope は "perSpirit"|"perBatch"（${String(obj["scope"])}）`)
            }
            const kinds = obj["kinds"]
            if (JSON.stringify(kinds) !== JSON.stringify(["spirit"]) && JSON.stringify(kinds) !== JSON.stringify(["spirit", "ultimate"])) {
                add(c.cardId, `${effectId} の leavingCoresPartial.kinds は ["spirit"] か ["spirit","ultimate"]`)
            }
        }
        // C-8：profileAsGrant は欄を全部必須にする（欠けた欄が印刷値のまま残る形を書けなくする）
        if (kind === "profileAsGrant") {
            const profile = obj["profile"] as Record<string, unknown> | undefined
            if (obj["target"] !== "opponentAll" || JSON.stringify(obj["kinds"]) !== JSON.stringify(["spirit", "ultimate"]) || obj["effectsDisabled"] !== true) {
                add(c.cardId, `${effectId} の profileAsGrant は target:"opponentAll"・kinds:["spirit","ultimate"]・effectsDisabled:true が要る（C-8）`)
            }
            for (const field of ["kind", "colors", "cost", "name", "families", "levels", "symbols"]) {
                if (profile?.[field] === undefined) add(c.cardId, `${effectId} の profileAsGrant.profile.${field} が無い（C-8。欄は全部必須）`)
            }
            if (!Array.isArray(profile?.["levels"]) || (profile["levels"] as unknown[]).length === 0) {
                add(c.cardId, `${effectId} の profileAsGrant.profile.levels は1つ以上要る（C-8）`)
            }
        }
        // C-16：alsoFrom:"burst" は発動中バースト自身＋手札の同時無償召喚だけ。
        // picks・side 等を併用するとバースト候補だけ無言で範囲がずれるので書けなくする
        if (obj["type"] === "moveCards" && obj["alsoFrom"] === "burst") {
            if (!(obj["from"] === "hand" && obj["dest"] === "summon" && obj["count"] === "all" && obj["upTo"] === true && obj["pay"] === "free")) {
                add(c.cardId, `${effectId} の moveCards alsoFrom:"burst" は from:"hand"・dest:"summon"・count:"all"・upTo:true・pay:"free" の組み合わせだけ書ける`)
            }
            for (const banned of ["side", "chooserIsTarget", "onlyEventCard", "onlySelfCard", "hitCardOnly", "optional", "ask", "orHand", "requireCandidate", "lastMovedOnly", "fromEvent", "picks", "picksOptional", "askAll", "countCounter", "costBudget", "combineToEach"]) {
                if (obj[banned] !== undefined) add(c.cardId, `${effectId} の moveCards alsoFrom:"burst" と ${banned} は併用できない（C-16）`)
            }
            const pick = obj["pick"] as Record<string, unknown> | undefined
            if (pick?.["cardType"] !== "spirit") add(c.cardId, `${effectId} の moveCards alsoFrom:"burst" は pick.cardType:"spirit" が要る（C-16）`)
        }
        // 裏向き手元の除外は中身で絞らない・相手の裏向きを選ばせない（中身が漏れる。FW1-4）
        if (obj["type"] === "moveCards" && obj["from"] === "tegamotoFaceDown") {
            for (const banned of ["pick", "alsoFrom", "side", "chooserIsTarget"]) {
                if (obj[banned] !== undefined) add(c.cardId, `${effectId} の moveCards from:"tegamotoFaceDown" と ${banned} は併用できない（FW1-4）`)
            }
        }
        if (obj["type"] === "takeGrandwalkerCores" && obj["to"] === "lastSummonedBurstSelf" && obj["countCounter"] !== "lastSummonedCount") {
            add(c.cardId, `${effectId} の takeGrandwalkerCores to:"lastSummonedBurstSelf" には countCounter:"lastSummonedCount" が要る（C-16）`)
        }
        if (obj["type"] === "takeGrandwalkerCores" && obj["alsoFromReserve"] === true) {
            const pick = obj["pick"] as Record<string, unknown> | undefined
            if (obj["share"] !== "spread" || obj["to"] !== "ownSpirit" || pick?.["side"] !== "own") {
                add(c.cardId, `${effectId} の takeGrandwalkerCores alsoFromReserve:true は to:"ownSpirit"・share:"spread"・pick.side:"own" だけ（G50-31）`)
            }
        }
        if (obj["type"] === "timedEffect" && Array.isArray(obj["content"])) {
            for (const x of obj["content"]) {
                if (!x || typeof x !== "object") continue
                const content = x as Record<string, unknown>
                checkType(effectId, "timedEffect.content", content["type"], VALID_TIMED_CONTENT_TYPES)
                if (content["type"] === "playerRule" && content["rule"] && typeof content["rule"] === "object") {
                    checkType(effectId, "playerRule.rule", (content["rule"] as Record<string, unknown>)["type"], VALID_PLAYER_RULE_TYPES)
                }
            }
        }
        for (const [key, value] of Object.entries(obj)) {
            const isGrandwalkerPick =
                ((obj["type"] === "takeGrandwalkerCores" ||
                    obj["type"] === "placeGrandwalkerCores" ||
                    obj["type"] === "destroyGrandwalker" ||
                    obj["type"] === "useGrandwalkerTenshin" ||
                    obj["type"] === "grandwalkerCoreFloorByOpponent" ||
                    obj["type"] === "grandwalkerDomainDisabled" ||
                    obj["type"] === "grandwalkerSkillExtraCost" ||
                    obj["kind"] === "oracleDeployReplace" ||
                    // refreshGrandwalkers（G50-12）：pick は GrandwalkerPick（side・tenshin・excludeName を持つ）
                    obj["type"] === "refreshGrandwalkers") ||
                    (typeof obj["count"] === "number" && obj["to"] === "void") ||
                    // removeCores.repeatByGrandwalkerPay（C-19）：pick は GrandwalkerPick。中身は repeat 枝の検査が見る
                    (typeof obj["max"] === "number" && obj["to"] === "void" && obj["share"] === "spread") ||
                    // flashSummonFromHand.grandwalkerPay（#2525【音速】）：pick は GrandwalkerPick
                    parentKey === "grandwalkerPay") &&
                key === "pick"
            const isPickField = (PICK_FIELD_NAMES.has(key) && !isGrandwalkerPick) || (key === "filter" && (obj["type"] === "activateBurstIgnoringCondition" || obj["type"] === "invokeFieldMagicEffect"))
            if (isPickField && value && typeof value === "object") {
                if (Array.isArray(value)) {
                    for (const el of value) {
                        if (el && typeof el === "object") checkPickObject(c.cardId, effectId, key, el as Record<string, unknown>, add)
                    }
                } else {
                    checkPickObject(c.cardId, effectId, key, value as Record<string, unknown>, add)
                }
            }
            walk(value, effectId, key)
        }
    }
    walk(c.effects, c.cardId)
    if (c.summonCondition !== undefined) walk(c.summonCondition, c.cardId)
}

// バースト条件が相手起因（「相手による自分のスピリット破壊後」
// 「相手の効果によって相手の手札が増えた後」等）なら byOpponentEffectOnly が要る。
// 印が無いと自分の効果・バトル以外・通常ドローでも発動してしまう
// （#1221。BS32-023・BS32-077 で漏れた）。逆に印があるのに条件文が相手起因で
// ないものも、発動すべき場面で発動しなくなるので落とす。
// 条件文は効果文の「バースト：〜」の並びと burst エントリの並びを対応させる
function checkBurstByOpponentEffectOnly(c: CardData, add: (cardId: string, message: string) => void): void {
    const bursts = (c.effects as { id?: string; kind?: string; event?: string; byOpponentEffectOnly?: unknown }[]).filter((e) => e.kind === "burst")
    if (bursts.length === 0) return
    const phrases = [...c.effect.matchAll(/【S?バースト(?:転召)?：([^】]*)】|【バースト封印】：([^\n]*)/g)].map((m) => (m[1] ?? m[2])!)
    if (phrases.length !== bursts.length) {
        add(c.cardId, `バースト条件文が ${phrases.length} 個なのに burst エントリが ${bursts.length} 個ある（byOpponentEffectOnly の対応を検査できない）`)
        return
    }
    bursts.forEach((e, i) => {
        const phrase = phrases[i]!
        const opponentCaused = /相手による|相手の効果/.test(phrase)
        if (opponentCaused && e.byOpponentEffectOnly !== true) {
            add(c.cardId, `${e.id ?? e.kind} は「${phrase}」なのに byOpponentEffectOnly が無い（相手起因でない出来事でも発動してしまう）`)
        }
        if (!opponentCaused && e.byOpponentEffectOnly === true) {
            add(c.cardId, `${e.id ?? e.kind} は「${phrase}」なのに byOpponentEffectOnly がある（発動すべき場面で発動しなくなる）`)
        }
    })
}

// keyword ラベルの値の検査。従来は kind:"keyword" のエントリだけを見ていたが、
// ラベルは triggered / magic / step 等にも付く（【連鎖】【起導】等。kind:"keyword" 以外が約400件）。
// 誤記すると「【連鎖】を持つ」等の参照に当たらなくなるだけで、他は正常に動くため気づけない。
// 兄弟軸（keywordFilter 等、型が Keyword / Keyword[] の欄）も欄名リストの再帰 walk で一括して見る
// （欄名は型宣言から洗ったもの。has / asked のような汎用名は同名異義の誤検出を避けて入れない）
const KEYWORD_FIELD_NAMES = new Set([
    "keyword", "keywordFilter", "keywordExclude", "keywordFilterAny", "ownKeyword", "ownHasKeyword",
    "winnerKeywordFilter", "whileOwnAttackerKeyword", "sourceKeyword", "requireOwnKeyword",
    "ownFieldHasKeywordAny", "orKeyword", "keywords", "keywordBody", "keywordActivatedFilter",
    "keepToHandIfKeyword", "attackerKeyword", "discardHandKeyword",
])

function checkKeywordLabels(c: CardData, add: (cardId: string, message: string) => void): void {
    const walk = (node: unknown, effectId: string): void => {
        if (Array.isArray(node)) {
            for (const x of node) walk(x, effectId)
            return
        }
        if (node === null || typeof node !== "object") return
        const obj = node as Record<string, unknown>
        if (typeof obj["id"] === "string" && typeof obj["kind"] === "string") effectId = obj["id"]
        for (const [key, value] of Object.entries(obj)) {
            if (KEYWORD_FIELD_NAMES.has(key)) {
                for (const v of Array.isArray(value) ? value : [value]) {
                    if (typeof v !== "string" || !VALID_KEYWORDS.has(v)) {
                        add(c.cardId, `${effectId} の ${key} が未知の keyword: ${String(v)}（「そのキーワードを持つ」参照に当たらなくなる）`)
                    }
                }
            }
            walk(value, effectId)
        }
    }
    walk(c.effects, c.cardId)
    if (c.summonCondition !== undefined) walk(c.summonCondition, c.cardId)
}

// 効果文の見出しとデータ側ラベルの対応検査。見出しがあるのにラベルが無いと、
// 「【連鎖】を持つ」「【チーム：X】」参照に一切当たらない（BS25-031 / BS29-X02 の rensa、
// BS26-035 の team が実際に欠けていた）。逆にラベルだけあって見出しが無いのも取り込みミス。
// 【チーム：A/B】は複数チーム所属の表記なので / で割る
function checkKeywordHeadings(c: CardData, add: (cardId: string, message: string) => void): void {
    const text = c.effect ?? ""
    const hasRensaLabel = (c.effects as { keyword?: unknown }[]).some((e) => e.keyword === "rensa")
    if (/【連鎖：/.test(text) && !hasRensaLabel) {
        add(c.cardId, "効果文に【連鎖：条件】があるのに keyword:\"rensa\" のラベルが無い（「【連鎖】を持つ」に当たらない）")
    }
    if (!/【連鎖/.test(text) && hasRensaLabel) {
        add(c.cardId, "keyword:\"rensa\" のラベルがあるのに効果文に【連鎖】の見出しが無い")
    }
    const headingTeams = [...text.matchAll(/【チーム：([^】]+)】/g)].flatMap((m) => m[1]!.split("/"))
    for (const team of headingTeams) {
        if (!(c.team ?? []).includes(team)) add(c.cardId, `効果文に【チーム：${team}】があるのに team 欄に無い（チーム参照に当たらない）`)
    }
    for (const team of c.team ?? []) {
        if (!headingTeams.includes(team)) add(c.cardId, `team 欄の「${team}」に対応する【チーム：${team}】が効果文に無い`)
    }
    const headingTypes = [...text.matchAll(/【タイプ：([^】]+)】/g)].map((m) => m[1]!)
    for (const tag of headingTypes) {
        if (!(c.typeTags ?? []).includes(tag)) add(c.cardId, `効果文に【タイプ：${tag}】があるのに typeTags に無い（タイプ参照に当たらない）`)
    }
    for (const tag of c.typeTags ?? []) {
        if (!headingTypes.includes(tag)) add(c.cardId, `typeTags の「${tag}」に対応する【タイプ：${tag}】が効果文に無い`)
    }
    for (const e of c.effects) {
        if (e.kind === "triggered" && e.keyword === "soulDrive") {
            const count = findSoulDrivePays(e.action).length
            if (count !== 1) {
                add(c.cardId, `${e.id} は keyword:"soulDrive" なのにソウルコア除外の pay が ${count} 個ある（ちょうど1つ必要）`)
            }
        }
    }
}

// PROMO18-u02 で足した軸の組み合わせ検査（型で書けない組み合わせの JSON 側の鏡）
function checkNewPartAxes(c: CardData, add: (cardId: string, message: string) => void): void {
    const ifKeys = new Map<string, { effectId: string; then: string }[]>()
    const walk = (node: unknown, effectId: string): void => {
        if (!node || typeof node !== "object") return
        if (Array.isArray(node)) {
            for (const x of node) walk(x, effectId)
            return
        }
        const o = node as Record<string, unknown>
        if (typeof o["id"] === "string" && typeof o["kind"] === "string") effectId = o["id"]
        if (o["type"] === "useGrandwalkerSkill") {
            const tc = o["treatedCount"]
            if (tc !== null && (typeof tc !== "number" || !Number.isInteger(tc) || tc < 1)) {
                add(c.cardId, `${effectId} の useGrandwalkerSkill.treatedCount は正の整数か null のみ（省略不可。FP18-2）`)
            }
        }
        if (o["type"] === "heavyExhaust" && o["pierce"] !== null) {
            const p = o["pierce"]
            const armorNames = new Set<string>(ALL_ARMOR_NAMES)
            const cardTypes = new Set<string>(["spirit", "brave", "nexus", "magic", "ultimate"])
            const validPierce =
                typeof p === "object" &&
                p !== null &&
                !Array.isArray(p) &&
                Object.keys(p as Record<string, unknown>).length === 1 &&
                (("stoppedOnlyBy" in p && Array.isArray((p as Record<string, unknown>)["stoppedOnlyBy"]) && ((p as Record<string, unknown>)["stoppedOnlyBy"] as unknown[]).every((x) => typeof x === "string" && armorNames.has(x))) ||
                    ("notStoppedBy" in p && Array.isArray((p as Record<string, unknown>)["notStoppedBy"]) && ((p as Record<string, unknown>)["notStoppedBy"] as unknown[]).every((x) => typeof x === "string" && armorNames.has(x))) ||
                    ("ignoreSourceTypes" in p && Array.isArray((p as Record<string, unknown>)["ignoreSourceTypes"]) && ((p as Record<string, unknown>)["ignoreSourceTypes"] as unknown[]).every((x) => typeof x === "string" && cardTypes.has(x))))
            if (!validPierce) {
                add(c.cardId, `${effectId} の heavyExhaust.pierce は Pierce か null のみ（省略不可。FP18-5）`)
            }
        }
        if (o["type"] === "removeCores" && o["countMax"] !== undefined) {
            if (typeof o["count"] !== "number" || o["countCounter"] === undefined || typeof o["countMax"] !== "number" || !Number.isInteger(o["countMax"]) || (o["countMax"] as number) < 1) {
                add(c.cardId, `${effectId} の removeCores.countMax は数値 count＋countCounter と併用し1以上の整数のみ（FP18-17）`)
            }
        }
        if (o["kind"] === "costDelta" && o["filter"] !== undefined) {
            const f = o["filter"] as Record<string, unknown>
            if (o["target"] === "self" || o["target"] === "braveHost") add(c.cardId, `${effectId} の costDelta.filter は target:"ownAll"/"opponentAll" のときだけ（FP18-10）`)
            if (f["family"] !== undefined && o["familyFilter"] !== undefined) add(c.cardId, `${effectId} の costDelta に filter.family と familyFilter が両方ある（二重表記）`)
            if (f["color"] !== undefined && o["colorFilter"] !== undefined) add(c.cardId, `${effectId} の costDelta に filter.color と colorFilter が両方ある（二重表記）`)
            if (f["kinds"] !== undefined && o["kinds"] !== undefined) add(c.cardId, `${effectId} の costDelta に filter.kinds と kinds が両方ある（二重表記）`)
            if (f["cost"] !== undefined || f["minCost"] !== undefined || f["maxCost"] !== undefined) add(c.cardId, `${effectId} の costDelta.filter にコスト軸がある（自分のコスト変更を自分で参照する）`)
        }
        if (o["kind"] === "trashReturnAtStep" && o["turn"] !== "own" && o["turn"] !== "both") {
            add(c.cardId, `${effectId} の trashReturnAtStep.turn は "own" か "both" のみ（省略不可。FP18-11）`)
        }
        if (o["type"] === "if" && typeof o["oncePerTurn"] === "string") {
            const list = ifKeys.get(o["oncePerTurn"]) ?? []
            list.push({ effectId, then: JSON.stringify(o["then"]) })
            ifKeys.set(o["oncePerTurn"], list)
        }
        for (const v of Object.values(o)) walk(v, effectId)
    }
    walk(c.effects, "")
    for (const [key, list] of ifKeys) {
        if (list.length >= 2 && new Set(list.map((x) => x.then)).size > 1) {
            add(c.cardId, `if の共有キー "${key}" を使うエントリ同士で then が違う（『アタック/破壊時』共有は同じ中身のはず。FP18-3）`)
        }
    }
    const selfNullKinds = new Set(["handActivated", "magic", "burst", "onHandDiscardedByOpponentEffect", "onHandDiscardedOrToTegamoto", "onSelfPutToTrashByEffect"])
    for (const e of c.effects as unknown as Record<string, unknown>[]) {
        const action = e["action"] as Record<string, unknown> | undefined
        if (e["oncePerTurn"] === true && action?.["type"] === "if" && typeof action["oncePerTurn"] === "string") {
            add(c.cardId, `${String(e["id"])} にエントリの oncePerTurn と if の共有キーが両方ある（二重のターン1回）`)
        }
        if (typeof e["kind"] === "string" && selfNullKinds.has(e["kind"])) {
            const checkSelfNullOnce = (node: unknown): void => {
                if (Array.isArray(node)) {
                    for (const item of node) checkSelfNullOnce(item)
                    return
                }
                if (!node || typeof node !== "object") return
                const o = node as Record<string, unknown>
                if ((o["type"] === "if" || o["type"] === "pay") && typeof o["oncePerTurn"] === "string" && o["onceScope"] !== "name") {
                    add(c.cardId, `${String(e["id"])}（${String(e["kind"])}）は発生源の個体が無いので、${String(o["type"])}.oncePerTurn には onceScope: "name" が必須`)
                }
                for (const v of Object.values(o)) checkSelfNullOnce(v)
            }
            checkSelfNullOnce(action)
        }
    }
}

// 創界神ネクサスの必須の欄を、効果文の《神託》〔…〕と「最大N個」に照らす（取り込み元に欄が無く、手で書き写すため）
function checkGrandwalker(id: string, c: Extract<CardData, { nexusKind: "grandwalker" }>, add: (cardId: string, message: string) => void): void {
    const effect = String(c.effect ?? "").normalize("NFKC")
    const minLevel = c.levels.reduce((a, b) => (b.level < a.level ? b : a))
    if (minLevel.cores !== 0) add(id, "創界神ネクサスの最小Lvのコアが0でない（配置のときにコアを置けないので場に残れない）")
    const limit = effect.match(/コアは最大(\d+)個/)?.[1]
    if (c.coreLimit !== (limit === undefined ? null : Number(limit))) add(id, `coreLimit が ${String(c.coreLimit)} だが、効果文は${limit === undefined ? "上限なし" : `最大${limit}個`}`)
    const heading = effect.match(/^《神託》.*$/m)?.[0]
    if (heading === undefined || c.oracle === undefined) {
        add(id, "創界神ネクサスに oracle か、効果文の《神託》が無い")
        return
    }
    const terms = [...heading.matchAll(/〔([^〕]*)〕/g)].flatMap((m) => m[1]!.split("、").filter((s) => s.length > 0))
    if (terms.length !== c.oracle.targets.length) add(id, `《神託》の〔…〕が${terms.length}個だが、oracle.targets は${c.oracle.targets.length}個`)
    terms.forEach((term, i) => {
        const min = term.match(/コスト(\d+)以上/)?.[1]
        const cost = c.oracle.targets[i]?.cost
        const got = typeof cost === "object" ? cost.min : undefined
        if (got !== (min === undefined ? undefined : Number(min))) add(id, `《神託》の〔${term}〕と oracle.targets[${i}] のコストが違う`)
    })
    const per = heading.match(/神託は(ターン|ステップ)に1回/)?.[1]
    if (c.oracle.limit?.per !== (per === undefined ? undefined : per === "ターン" ? "turn" : "step")) add(id, `《神託》の回数の制限と oracle.limit が違う（${JSON.stringify(c.oracle.limit)}）`)
    const printed = new Set([...effect.matchAll(/【神技:(\d+(?:\/\d+)*)】/g)].flatMap((m) => m[1]!.split("/").map(Number)))
    const printedTenshin = new Set([...effect.matchAll(/【転神:(\d+(?:\/\d+)*)】/g)].flatMap((m) => m[1]!.split("/").map(Number)))
    for (const e of c.effects as GrandwalkerEffectDef[]) {
        const json = JSON.stringify(e)
        const counts = [...json.matchAll(/"type":"grandwalkerCores","count":(\d+)/g)].map((m) => Number(m[1]))
        const isTenshinEntry = json.includes('"type":"tenshin"') || ("keyword" in e && e.keyword === "tenshin")
        if (e.ability === undefined) add(id, `${e.id} に ability が無い`)
        if (isTenshinEntry) {
            if (e.ability !== null) add(id, `${e.id} は【転神】なので ability は null にする（現在: ${String(e.ability)}）`)
            for (const n of counts) if (!printedTenshin.has(n)) add(id, `${e.id} はコア${n}個を払うが、効果文に【転神：${n}】が無い`)
        } else {
            if ((e.ability === "skill") !== (counts.length > 0 || e.kind === "soulDriveAltPay")) add(id, `${e.id} の ability は ${String(e.ability)} だが、grandwalkerCores の支払いは${counts.length}個`)
            for (const n of counts) if (!printed.has(n)) add(id, `${e.id} はコア${n}個を払うが、効果文に【神技：${n}】が無い`)
        }
        if (e.ability === "domain" && !effect.includes("【神域】")) add(id, `${e.id} は ability:"domain" だが、効果文に【神域】が無い`)
    }
}

// 神話ブレイヴの必須の欄（nexusBraveCondition・whileCombined の hostKinds）と効果文の見出しを照らす（docs/design/SAGA_BRAVE.md §5.2）
const GRANDWALKER_PICK_KEYS = new Set(["side", "self", "name", "nameIncludes", "family", "color", "onlyColor", "minColors", "minCores", "maxCores", "notSelf", "excludeName"])
const BRAVE_HOST_KINDS = new Set(["spirit", "ultimate", "grandwalker"])

function checkSagaBrave(id: string, c: Extract<CardData, { braveKind: "saga" }>, add: (cardId: string, message: string) => void): void {
    const cond = c.nexusBraveCondition as unknown as Record<string, unknown> | undefined
    if (cond === undefined || typeof cond !== "object" || Array.isArray(cond)) {
        add(id, "神話ブレイヴに nexusBraveCondition が無い")
    } else {
        const keys = Object.keys(cond)
        if (keys.length === 0) add(id, "nexusBraveCondition が空")
        for (const k of keys) {
            if (!GRANDWALKER_PICK_KEYS.has(k)) add(id, `nexusBraveCondition に未知のキー: ${k}`)
        }
    }
    const effectText = String(c.effect ?? "").normalize("NFKC")
    const printedSkills = new Set([...effectText.matchAll(/【神技:(\d+(?:\/\d+)*)】/g)].flatMap((m) => m[1]!.split("/").map(Number)))
    const hasNexusHeading = /【ネクサス合体中】/.test(effectText)
    const hasSpiritHeading = /【スピリット(?:[\/／]アルティメット)?合体中】/.test(effectText)
    const hasUltimateHeading = /【(?:スピリット[\/／])?アルティメット合体中】/.test(effectText)
    const hasAnyCombinedHeading = /【合体中】/.test(effectText)
    const seenHostKinds = new Set<string>()
    for (const raw of (c.effects ?? []) as unknown as Record<string, unknown>[]) {
        if (raw["whileCombined"] === undefined) continue
        const eid = String(raw["id"] ?? "(idなし)")
        const hk = raw["hostKinds"]
        if (!Array.isArray(hk) || hk.length === 0) {
            add(id, `${eid}: 神話ブレイヴの whileCombined に hostKinds が無い`)
            continue
        }
        let hasGrandwalker = false
        for (const k of hk) {
            if (typeof k !== "string" || !BRAVE_HOST_KINDS.has(k)) {
                add(id, `${eid}: hostKinds に未知の値: ${String(k)}`)
                continue
            }
            seenHostKinds.add(k)
            if (k === "grandwalker") {
                hasGrandwalker = true
                if (!hasNexusHeading && !hasAnyCombinedHeading) add(id, `${eid}: hostKinds に "grandwalker" があるが、効果文に【ネクサス合体中】／【合体中】が無い`)
            }
            if (k === "spirit" && !hasSpiritHeading && !hasAnyCombinedHeading) add(id, `${eid}: hostKinds に "spirit" があるが、効果文に【スピリット合体中】／【合体中】が無い`)
            if (k === "ultimate" && !hasUltimateHeading && !hasAnyCombinedHeading) add(id, `${eid}: hostKinds に "ultimate" があるが、効果文に【アルティメット合体中】／【合体中】が無い`)
        }
        if (hasGrandwalker) {
            const ability = raw["ability"]
            const counts = [...JSON.stringify(raw).matchAll(/"type":"grandwalkerCores","count":(\d+)/g)].map((m) => Number(m[1]))
            if (ability === undefined) {
                add(id, `${eid} に ability が無い`)
            } else if (ability !== "skill" && ability !== "domain" && ability !== null) {
                add(id, `${eid} の ability が不正: ${String(ability)}`)
            } else {
                if ((ability === "skill") !== (counts.length > 0 || raw["kind"] === "soulDriveAltPay")) {
                    add(id, `${eid} の ability は ${String(ability)} だが、grandwalkerCores の支払いは${counts.length}個`)
                }
                for (const n of counts) if (!printedSkills.has(n)) add(id, `${eid} はコア${n}個を払うが、効果文に【神技：${n}】が無い`)
                if (ability === "domain" && !effectText.includes("【神域】")) add(id, `${eid} は ability:"domain" だが、効果文に【神域】が無い`)
            }
        }
    }
    if (hasNexusHeading && !seenHostKinds.has("grandwalker")) add(id, "効果文に【ネクサス合体中】があるが、hostKinds に \"grandwalker\" を持つ whileCombined が無い")
    if (hasSpiritHeading && !seenHostKinds.has("spirit")) add(id, "効果文に【スピリット合体中】があるが、hostKinds に \"spirit\" を持つ whileCombined が無い")
    if (hasUltimateHeading && !seenHostKinds.has("ultimate")) add(id, "効果文に【アルティメット合体中】があるが、hostKinds に \"ultimate\" を持つ whileCombined が無い")
}

export function validateCards(cards: CardData[]): ValidationIssue[] {
    // coverage:effects はカードデータのオブジェクトに計測用の __eid を刻むので、smoke から呼ばれたときに未知の軸と数えないよう外す
    cards = JSON.parse(JSON.stringify(cards, (k, v: unknown) => (k === "__eid" ? undefined : v))) as CardData[]
    const issues: ValidationIssue[] = []
    const add = (cardId: string, message: string): void => {
        issues.push({ cardId, message })
    }
    const seenIds = new Set<string>()
    const nameById = new Map<string, string>()
    // 効果エントリの levels の上限。カード表の最大 Lv から導出するので、Lv7 のセットが来たら自動で広がる。
    // 下限6は、単体カードだけを渡す呼び出し（smoke の誤記確認）でも現行の Lv6 までを許すため
    const maxEffectLevel = Math.max(6, ...cards.flatMap((c) => (c.levels ?? []).map((lv) => lv.level)))

    for (const c of cards) {
        const id = c?.cardId ?? "(cardId なし)"

        // --- 基本構造 ---
        if (typeof c.cardId !== "string" || c.cardId === "") add(id, "cardId が文字列でない")
        if (seenIds.has(c.cardId)) add(id, "cardId が重複している")
        // 「歌鳥･漂精」のように1つの文字列にまとめると、どちらの系統を指定する効果も当たらない（BS07-039）
        for (const f of c.family) if (/[･・/、,\s]/.test(f)) add(id, `系統が1つの文字列にまとまっている: ${f}`)
        seenIds.add(c.cardId)
        nameById.set(c.cardId, c.name)

        if (typeof c.name !== "string" || c.name === "") add(id, "name が空")
        if (!VALID_TYPES.has(c.type)) add(id, `type が不正: ${String(c.type)}`)
        if (typeof c.cost !== "number" || c.cost < 0) add(id, `cost が不正: ${String(c.cost)}`)

        // --- 色 ---
        if (!Array.isArray(c.colors) || c.colors.length === 0) {
            add(id, "colors が空（単色でも要素1が必要）")
        } else {
            for (const col of c.colors) {
                if (!VALID_COLORS.has(col)) add(id, `colors に未知の色: ${String(col)}`)
            }
        }
        if (c.type === "ultimate" && c.summonCondition === undefined) add(id, "アルティメットに summonCondition が無い（ULTIMATE.md §10）")
        for (const col of c.reduction ?? []) {
            if (col !== "ultimate" && col !== "god" && !VALID_COLORS.has(col)) add(id, `reduction に未知の色: ${String(col)}`)
        }
        for (const col of c.symbol ?? []) {
            if (col !== "ultimate" && col !== "god" && !VALID_COLORS.has(col)) add(id, `symbol に未知の色: ${String(col)}`)
        }
        // 軽減シンボルには**自色が少なくとも1つ**含まれるはず。
        // ⚠️ かつては「自色の範囲に収まるはず」という検査だったが、
        //    **第九弾「超星」（BS09）が異色軽減を導入した**ため成り立たなくなった
        //    （91枚中37枚が自色＋他色1色の軽減を持つ。BS09-014 闇騎士ボールス＝紫で赤2紫2）。
        //    軽減の計算（shared/cost.ts）は色ごとに数えるので engine 側の変更は要らない。
        //    自色が1つも無いものだけを取り込みミスとして拾う形に弱めてある
        if (Array.isArray(c.colors) && (c.reduction ?? []).length > 0 && id !== "SD42-CP09") {
            // アルティメットの極シンボルだけの軽減（SD27-006）は自色を含まないが、軽減の計算は極シンボルを数える。
            // SD42-CP09（仮面ライダーW ジョーカージョーカー）は公式印刷が紫で軽減が赤2緑2（自色なし）
            // 仮面ライダーW（CB04-012 ほか）は、色が赤/白でも軽減とシンボルが緑（印刷を確認済み）。シンボルの色と合っていれば取り込みミスではない
            if (!(c.reduction ?? []).some((col) => col === "ultimate" || col === "god" || (c.colors as string[]).includes(col) || (c.symbol as string[] | undefined)?.includes(col))) {
                add(id, `reduction に自色が1つも含まれない（colors=${c.colors.join("/")} / reduction=${(c.reduction ?? []).join("/")}）`)
            }
        }

        // --- レベル ---
        if (c.type === "magic") {
            if (c.levels.length !== 0) add(id, "magic なのに levels が空でない")
            if (c.symbol.length !== 0) add(id, "magic なのに symbol が空でない")
        } else {
            if (!Array.isArray(c.levels) || c.levels.length === 0) {
                add(id, `${c.type} なのに levels が空`)
            } else {
                let prevLevel = 0
                let prevCores = -1
                for (const lv of c.levels) {
                    if (lv.level <= prevLevel) add(id, `levels の level が昇順でない（${lv.level}）`)
                    if (lv.cores < prevCores) add(id, `levels の cores が昇順でない（Lv${lv.level}=${lv.cores}）`)
                    prevLevel = lv.level
                    prevCores = lv.cores
                }
            }
            // ブレイヴは「シンボル：なし」が実在する（BS10-062 砲凰竜フェニック・キャノン。BRAVE.md §1.5）。
            // ネクサスでは PB13-05 グラウンド・オブ・ロロが「シンボル：なし」（公式 Q24445）
            if (c.symbol.length === 0 && c.type !== "brave" && c.nexusKind !== "creationStone" && !SYMBOLLESS_VERIFIED.has(c.cardId)) add(id, `${c.type} なのに symbol が空`)
        }

        // --- ブレイヴ（docs/design/BRAVE.md §9）---
        if (c.type === "brave") {
            if (!Array.isArray(c.braveLevels) || c.braveLevels.length === 0) {
                add(id, "brave なのに braveLevels（合体状態のレベル表）が無い")
            } else {
                // 合体中のブレイヴはコアを持たない（コアはホスト側に集約される）。
                // Lv1 の cores が 0 でないと currentLevel が Lv0 に落ち、【合体中】効果が無言で発火しなくなる
                const lv1 = c.braveLevels.find((lv: { level: number }) => lv.level === 1)
                if (!lv1) add(id, "braveLevels に Lv1 が無い")
                else if (lv1.cores !== 0) add(id, `braveLevels の Lv1 の cores が 0 でない（${lv1.cores}）`)
                let prevLevel = 0
                let prevCores = -1
                for (const lv of c.braveLevels) {
                    if (lv.level <= prevLevel) add(id, `braveLevels の level が昇順でない（${lv.level}）`)
                    if (lv.cores < prevCores) add(id, `braveLevels の cores が昇順でない（Lv${lv.level}=${lv.cores}）`)
                    prevLevel = lv.level
                    prevCores = lv.cores
                }
            }
            const checkCond = (label: string, cond: unknown): void => {
                const terms = cond === undefined ? [] : Array.isArray(cond) ? cond : [cond]
                if (terms.length === 0) add(id, `${label} が空`)
                for (const t of terms) {
                    const keys = Object.keys(t as Record<string, unknown>)
                    if (keys.length === 0) add(id, `${label} の項が空`)
                    for (const k of keys) {
                        if (!["family", "familyAll", "kind", "minCost", "maxCost", "minSymbols", "symbolColor", "color", "onlyColor", "cardName", "vanilla", "keyword"].includes(k)) add(id, `${label} に未知のキー: ${k}`)
                    }
                }
            }
            // 種類は効果文・系統の決まり文句と照らす（書いた種類が違えば、種類の決まりが丸ごと外れる。#1937）
            const imajinText = /アタックとブロックができ(ない|ず)/.test(String(c.effect ?? "")) || /右合体条件/.test(String(c.effect ?? ""))
            if ((c.braveKind === "imajin") !== imajinText) add(id, `braveKind が ${String(c.braveKind)} だが、効果文は${imajinText ? "異魔神" : "普通"}のブレイヴ`)
            const pilotText = !imajinText && /このブレイヴはスピリット状態のとき、アタック\/ブロックできない/.test(String(c.effect ?? ""))
            if ((c.braveKind === "pilot") !== pilotText) add(id, `braveKind が ${String(c.braveKind)} だが、効果文は${pilotText ? "パイロット" : "パイロット以外"}のブレイヴ`)
            const sagaFamily = c.family.includes("神話")
            if ((c.braveKind === "saga") !== sagaFamily) add(id, `braveKind が ${String(c.braveKind)} だが、系統は${sagaFamily ? "神話" : "神話以外"}のブレイヴ`)
            if (c.braveKind === "saga") {
                checkSagaBrave(id, c, add)
            } else if (c.nexusBraveCondition !== undefined) {
                add(id, "神話ブレイヴでないのに nexusBraveCondition を持つ")
            }
            if (c.braveCondition !== undefined && c.braveSlots !== undefined) {
                add(id, "braveCondition と braveSlots は併用できない")
            } else if (c.braveSlots !== undefined) {
                const slots = c.braveSlots as { left?: unknown; right?: unknown }
                if (slots.left === undefined || slots.right === undefined) {
                    add(id, "braveSlots には left と right の両方が必要")
                } else {
                    checkCond("braveSlots.left", slots.left)
                    checkCond("braveSlots.right", slots.right)
                }
            } else if (c.braveCondition === undefined) {
                add(id, "brave なのに braveCondition（合体条件）が無い")
            } else {
                checkCond("braveCondition", c.braveCondition)
            }
            // 合体条件は取り込み元に欄が無く、手で書き写すので、効果文と照らす（2026-12-23：異魔神3枚が braveSlots でなく
            // braveCondition になっていて、単体でアタックでき、2体目に合体できなかった。#1937）
            const slotsOf = c.braveSlots as { left?: unknown; right?: unknown } | undefined
            for (const m of String(c.effect ?? "").matchAll(/^(右|左)?合体条件[：:](.*)$/gm)) {
                const label = `${m[1] ?? ""}合体条件`
                const got = m[1] === undefined ? c.braveCondition : m[1] === "右" ? slotsOf?.right : slotsOf?.left
                if (got === undefined) {
                    add(id, `効果文に「${label}」があるのに ${m[1] === undefined ? "braveCondition" : "braveSlots"} が無い`)
                    continue
                }
                const min = /^コスト(\d+)以上$/.exec(m[2]!.trim().normalize("NFKC"))?.[1]
                if (min !== undefined && JSON.stringify([got].flat()) !== JSON.stringify([{ minCost: Number(min) }])) add(id, `「${label}：コスト${min}以上」とデータの合体条件が違う（${JSON.stringify(got)}）`)
                const only = /^(赤|紫|緑|白|黄|青)1色(?:＆コスト(\d+)以上)?$/.exec(m[2]!.trim().normalize("NFKC"))
                if (only) {
                    const colorOf: Record<string, string> = { 赤: "red", 紫: "purple", 緑: "green", 白: "white", 黄: "yellow", 青: "blue" }
                    const want = [{ onlyColor: colorOf[only[1]!], ...(only[2] !== undefined ? { minCost: Number(only[2]) } : {}) }]
                    if (JSON.stringify([got].flat()) !== JSON.stringify(want)) add(id, `「${label}：${m[2]!.trim()}」とデータの合体条件が違う（${JSON.stringify(got)}）`)
                }
            }
        } else if (c.braveKind !== undefined || c.braveLevels !== undefined || c.braveCondition !== undefined || c.braveSlots !== undefined || c.nexusBraveCondition !== undefined) {
            add(id, "ブレイヴでないのに braveKind/braveLevels/braveCondition/braveSlots/nexusBraveCondition を持つ")
        }

        if (c.type === "nexus") {
            // 種類は系統・効果文と照らす（書いた種類が違えば、種類の決まりが丸ごと外れる）
            const grandwalker = c.family.includes("創界神")
            const creationStone = c.family.includes("創界石")
            const expectedKind = grandwalker ? "grandwalker" : creationStone ? "creationStone" : "normal"
            if (c.nexusKind !== expectedKind) add(id, `nexusKind が ${String(c.nexusKind)} だが、系統は${expectedKind}のネクサス`)
            if (c.nexusKind === "grandwalker") checkGrandwalker(id, c, add)
            else if (c.oracle !== undefined || c.coreLimit !== undefined) add(id, "創界神ネクサスでないのに oracle/coreLimit を持つ")
            if (c.nexusKind === "creationStone") {
                if ((c as { unseal?: unknown }).unseal === undefined) add(id, "創界石ネクサスなのに unseal が無い")
            } else if ((c as { unseal?: unknown }).unseal !== undefined) {
                add(id, "創界石ネクサスでないのに unseal を持つ")
            }
        } else if (c.nexusKind !== undefined || c.oracle !== undefined || c.coreLimit !== undefined || (c as { unseal?: unknown }).unseal !== undefined) {
            add(id, "ネクサスでないのに nexusKind/oracle/coreLimit/unseal を持つ")
        }

        // --- 効果 ---
        if (!Array.isArray(c.effects)) {
            add(id, "effects が配列でない")
            continue
        }
        // 「《神託》か効果でボイドからコアが増え」と coresGainedFromVoid.alsoOracle: true の対応検査
        const effectTextNfkc = String(c.effect ?? "").normalize("NFKC")
        const hasOracleCoreGainText = effectTextNfkc.includes("《神託》か効果でボイドからコアが増え")
        const hasAlsoOracleFieldEvent = (c.effects as { kind?: string; event?: string; alsoOracle?: unknown }[]).some(
            (e) => (e.kind === "fieldEvent" || e.kind === "freeSummonFromHand") && e.event === "coresGainedFromVoid" && e.alsoOracle === true,
        )
        if (hasOracleCoreGainText && !hasAlsoOracleFieldEvent) {
            add(id, "効果文に「《神託》か効果でボイドからコアが増え」があるが、alsoOracle: true の coresGainedFromVoid が無い")
        }
        if (!hasOracleCoreGainText && hasAlsoOracleFieldEvent) {
            add(id, "alsoOracle: true の coresGainedFromVoid があるが、効果文に「《神託》か効果でボイドからコアが増え」が無い")
        }
        const seenEffectIds = new Set<string>()
        for (const e of c.effects as {
            id?: string
            kind?: string
            keyword?: string
            trigger?: string
            granted?: { trigger?: string }
            oncePerTurn?: boolean
            oncePerTurnPerSubject?: boolean
            onceScope?: string
            maxPerTurn?: number
            eventTarget?: string
            levels?: unknown
            event?: string
            cause?: string
            phaseTurn?: unknown
            condition?: unknown
        }[]) {
            // levels の形：null（レベル不問）か、空でない・重複なし・整数・上限以下の list のみ。
            // 範囲外（levels:[7] 等）や空 list は「その Lv にならない」ため無言で一度も発火しない。
            // 「効果 levels ⊆ カード表」は検査しない（BS31-XX01 は表が Lv1/Lv3 でも levels:[1,2,3] が正しい）
            if ("levels" in e && e.levels !== null) {
                const lv = e.levels
                if (
                    !Array.isArray(lv) ||
                    lv.length === 0 ||
                    lv.some((x) => typeof x !== "number" || !Number.isInteger(x) || x < 1 || x > maxEffectLevel) ||
                    new Set(lv).size !== lv.length
                ) {
                    add(id, `${String(e.id)} の levels が不正: ${JSON.stringify(lv)}（null か、1〜${maxEffectLevel} の重複なし整数 list のみ。範囲外・空は無言で発火しなくなる）`)
                }
            }
            // kind:"triggerSuppression" の trigger（発揮させないイベント名）も同様に検証する
            if (
                e.kind === "triggerSuppression" &&
                (!e.trigger || !VALID_TRIGGERS.has(e.trigger))
            ) {
                add(id, `未知の trigger（triggerSuppression）: ${String(e.trigger)}`)
            }
            // maxPerTurn（「ターンにN回まで」）も名前スコープで数えるので onceScope との併用を許す（BS20-X01）
            // uTriggerHitReplace（BS29-X07-3）の onceScope:"name" は、kind 自身の実装（logic/uTrigger.ts）が
            // oncePerTurn.ts で数えるので、汎用の oncePerTurn/maxPerTurn 併用は要らない
            if (e.kind !== "uTriggerHitReplace" && e.kind !== "trashSummonAtStep" && e.onceScope !== undefined && (e.onceScope !== "name" || (e.oncePerTurn !== true && e.oncePerTurnPerSubject !== true && e.maxPerTurn === undefined))) {
                add(id, `onceScope は oncePerTurn: true・oncePerTurnPerSubject: true・maxPerTurn と併用する "name" のみ（${String(e.id)}）`)
            }
            if (typeof e.id === "string") {
                if (seenEffectIds.has(e.id)) add(id, `effects の id が重複: ${e.id}`)
                seenEffectIds.add(e.id)
            }
            if (!e.kind || !VALID_KINDS.has(e.kind)) {
                add(id, `未知の effect kind: ${String(e.kind)}`)
            }
            // 「Uトリガーがヒットしている」の絞り込みは kinds を省くとスピリットだけになり、決して成り立たない
            for (const m of JSON.stringify(e).matchAll(/"uTriggerHitting":(\{[^{}]*\})/g)) {
                if (!/"kinds":\[[^\]]*"ultimate"/.test(m[1]!)) add(id, `uTriggerHitting の絞り込みに kinds:["ultimate"] が無い（${String(e.id)}）`)
            }
            // SHINKOURIN_PARTS §2：手札・トラッシュからの自発召喚系 5 kind は pay: EffectPay が必須（旧 cost は書けない）
            if (
                e.kind === "freeSummonFromHand" ||
                e.kind === "freeSummonFromHandOnDiscarded" ||
                e.kind === "grantSummonOnHandDiscarded" ||
                e.kind === "freeSummonFromHandOnOwnSummoned" ||
                e.kind === "freeSummonFromHandOnOwnDeckMill" ||
                e.kind === "trashSummonOnNameSummoned" ||
                e.kind === "burstSetSummonOnAttack" ||
                e.kind === "kourinOriginFreeSummon"
            ) {
                if (!isValidEffectPay((e as { pay?: unknown }).pay)) {
                    add(id, `${e.kind} の pay（EffectPay）が未指定または不正: ${String(e.id)}`)
                }
                if (e.kind === "freeSummonFromHandOnOwnSummoned" && "cost" in (e as Record<string, unknown>)) {
                    add(id, `freeSummonFromHandOnOwnSummoned に旧 cost は書けない（pay: { as: N } を使う）: ${String(e.id)}`)
                }
            }
            // cardSelfImmunity（S7）：zones（空配列不可・重複不可）と from（"any" | "opponent"）は必須
            if (e.kind === "cardSelfImmunity") {
                const raw = e as { zones?: unknown; from?: unknown }
                const validZone = (z: unknown): boolean => z === "hand" || z === "tegamoto" || z === "trash" || z === "revealed" || z === "kourinOrigin" || z === "fieldMagic"
                if (!Array.isArray(raw.zones) || raw.zones.length === 0 || !raw.zones.every(validZone) || new Set(raw.zones).size !== raw.zones.length) {
                    add(id, `cardSelfImmunity の zones が未指定または不正: ${String(e.id)}`)
                }
                if (raw.from !== "any" && raw.from !== "opponent") {
                    add(id, `cardSelfImmunity の from（"any" | "opponent"）が未指定または不正: ${String(e.id)}`)
                }
            }
            // burstSetSummonOnAttack（SD46-005-1）：アタッカーの絞り込みは必須（省略すると全アタックで聞いてしまう）
            if (e.kind === "burstSetSummonOnAttack" && (typeof (e as { attackerFilter?: unknown }).attackerFilter !== "object" || (e as { attackerFilter?: unknown }).attackerFilter === null)) {
                add(id, `burstSetSummonOnAttack の attackerFilter が未指定: ${String(e.id)}`)
            }
            if (e.kind === "burstSetSummonOnAttack" && c.type !== "spirit" && c.type !== "brave") {
                add(id, `burstSetSummonOnAttack はスピリット/ブレイヴのカードにだけ書ける: ${String(e.id)}`)
            }
            // onSelfPutToTrashByEffect（F47-28）：出所の限定 from（空配列不可・重複不可）と action は必須
            if (e.kind === "onSelfPutToTrashByEffect") {
                const raw = e as { from?: unknown; action?: unknown }
                const validFrom = (z: unknown): boolean => z === "deck" || z === "revealed" || z === "hand" || z === "tegamoto"
                if (!Array.isArray(raw.from) || raw.from.length === 0 || !raw.from.every(validFrom) || new Set(raw.from).size !== raw.from.length) {
                    add(id, `onSelfPutToTrashByEffect の from が未指定または不正: ${String(e.id)}`)
                }
                if (typeof raw.action !== "object" || raw.action === null) {
                    add(id, `onSelfPutToTrashByEffect の action が未指定: ${String(e.id)}`)
                }
            }
            // summon{from:"burst"} の pay（EffectPay）と payCost は併用できない（支払い方が二重になる）
            for (const m of JSON.stringify(e).matchAll(/\{[^{}]*"type":"summon"[^{}]*"from":"burst"[^{}]*\}/g)) {
                if (m[0].includes('"pay"') && m[0].includes('"payCost"')) {
                    add(id, `summon{from:"burst"} に pay と payCost は併用できない: ${String(e.id)}`)
                }
                if (m[0].includes('"burstSetEffect"')) {
                    add(id, `summon{from:"burst"} の burstSetEffect は内部用でカードデータに書けない: ${String(e.id)}`)
                }
            }
            // Q651：効果文に「オープンして〜手元」「手元〜表向きの」の破棄とあるのに discard{from:"tegamoto"} に faceUpOnly:true が無いデータを落とす
            const effectText = typeof (c as { effect?: unknown }).effect === "string" ? (c as { effect: string }).effect : ""
            if (/(?:オープンして[^。\n]*手元|手元[^。\n]*表向きの)[^。\n]*破棄/.test(effectText)) {
                for (const m of JSON.stringify(e).matchAll(/\{[^{}]*"type":"discard"[^{}]*"from":"tegamoto"[^{}]*\}/g)) {
                    if (!m[0].includes('"pick"') && !m[0].includes('"faceUpOnly":true')) {
                        add(id, `効果文が表向き手元のみの破棄なのに discard{from:"tegamoto"} に faceUpOnly:true が無い: ${String(e.id)}`)
                    }
                }
            }
            // freeSummonFromHand の ownLifeLost / ownSpiritDestroyed は原因（cause）が必須で、他の event には書けない（#1868・BS43 u10）
            if (e.kind === "freeSummonFromHand" && e.event === "ownLifeLost" && e.cause !== "any" && e.cause !== "opponentSpirit" && e.cause !== "opponent") {
                add(id, `freeSummonFromHand event:"ownLifeLost" の cause（"any" | "opponentSpirit" | "opponent"）が未指定: ${String(e.id)}`)
            }
            if (e.kind === "freeSummonFromHand" && e.event === "ownSpiritDestroyed") {
                const cObj = e.cause as { destroyed?: unknown; vanished?: unknown } | undefined
                const validDestroyed = cObj?.destroyed === "any" || cObj?.destroyed === "opponent" || cObj?.destroyed === "opponentEffect"
                const validVanished = cObj?.vanished === "none" || cObj?.vanished === "opponent" || cObj?.vanished === "opponentEffect"
                if (!cObj || !validDestroyed || !validVanished) {
                    add(id, `freeSummonFromHand event:"ownSpiritDestroyed" の cause（{ destroyed, vanished }）が不正または未指定: ${String(e.id)}`)
                }
                if ((e as { byOpponent?: unknown }).byOpponent !== undefined) {
                    add(id, `freeSummonFromHand event:"ownSpiritDestroyed" に旧 byOpponent は書けない（cause を使う）: ${String(e.id)}`)
                }
                if ((e as { byOpponentEffectOnly?: unknown }).byOpponentEffectOnly !== undefined) {
                    add(id, `freeSummonFromHand event:"ownSpiritDestroyed" に旧 byOpponentEffectOnly は書けない（cause の "opponentEffect" を使う）: ${String(e.id)}`)
                }
            }
            // S10 の出来事3つ：絞り込みとゾーンは必須（省略すると全アタック／全破棄で聞いてしまう）
            if (e.kind === "freeSummonFromHand" && (e.event === "opponentBattlerAttacked" || e.event === "ownBurstDiscardedByOpponent" || e.event === "opponentSummonedWithoutPaying" || e.event === "ownLifeLost")) {
                const raw = e as { subject?: unknown; burstPick?: unknown; zones?: unknown }
                const validZones = Array.isArray(raw.zones) && raw.zones.length > 0 && raw.zones.every((z) => z === "hand" || z === "trash") && new Set(raw.zones).size === raw.zones.length
                if (!validZones) {
                    add(id, `freeSummonFromHand event:"${e.event}" の zones（"hand" | "trash" の空でない重複なし配列）が未指定または不正: ${String(e.id)}`)
                }
                if (e.event === "opponentBattlerAttacked" && (typeof raw.subject !== "object" || raw.subject === null)) {
                    add(id, `freeSummonFromHand event:"opponentBattlerAttacked" の subject（アタッカーの絞り込み）が未指定: ${String(e.id)}`)
                }
                if (e.event === "ownBurstDiscardedByOpponent" && (typeof raw.burstPick !== "object" || raw.burstPick === null)) {
                    add(id, `freeSummonFromHand event:"ownBurstDiscardedByOpponent" の burstPick（破棄されたバーストの絞り込み）が未指定: ${String(e.id)}`)
                }
            }
            if (e.kind === "freeSummonFromHand" && e.event !== "opponentBattlerAttacked" && e.event !== "ownFlipped" && (e as { subject?: unknown }).subject !== undefined) {
                add(id, `freeSummonFromHand の subject は event:"opponentBattlerAttacked" / "ownFlipped" 限定: ${String(e.id)}`)
            }
            if (e.kind === "freeSummonFromHand" && e.event !== "ownBurstDiscardedByOpponent" && (e as { burstPick?: unknown }).burstPick !== undefined) {
                add(id, `freeSummonFromHand の burstPick は event:"ownBurstDiscardedByOpponent" 限定: ${String(e.id)}`)
            }
            // reviveOneDestroyedOwn（BS49-038-1）は残す1体の絞り込み filter が必須で、ownSpiritDestroyed 限定
            if (e.kind === "freeSummonFromHand" && (e as { reviveOneDestroyedOwn?: unknown }).reviveOneDestroyedOwn !== undefined) {
                const reviveOne = (e as { reviveOneDestroyedOwn?: { filter?: unknown } }).reviveOneDestroyedOwn
                if (e.event !== "ownSpiritDestroyed" || typeof reviveOne?.filter !== "object" || reviveOne.filter === null) {
                    add(id, `freeSummonFromHand の reviveOneDestroyedOwn は event:"ownSpiritDestroyed" 限定で filter が必須: ${String(e.id)}`)
                }
            }
            // placeCores slots（BS51-055-2・F54B-15）：枠は空でない配列で各枠に to が必須（self は filter 不可、spirit/nexus は filter 必須）。to:"spirit" 以外・spread／targets との併用は無言で壊れるので止める
            const slotActs: Record<string, unknown>[] = []
            collectActions(e, slotActs)
            for (const a of slotActs) {
                if (a.type !== "placeCores" || a.slots === undefined) continue
                const slots = a.slots
                const validSlots = Array.isArray(slots) && slots.length > 0 && slots.every((s) => {
                    if (typeof s !== "object" || s === null) return false
                    const slot = s as { to?: unknown; filter?: unknown }
                    if (slot.to === "self") return slot.filter === undefined
                    if (slot.to === "spirit" || slot.to === "nexus") return typeof slot.filter === "object" && slot.filter !== null
                    return false
                })
                if (!validSlots || a.to !== "spirit" || a.spread !== undefined || a.targets !== undefined) {
                    add(id, `placeCores slots は to:"spirit" で各枠に to（self または spirit/nexus+filter）が必須（spread／targets と併用不可）: ${String(e.id)}`)
                }
            }
            if (e.kind === "freeSummonFromHand" && e.event === "ownFieldMagicPlaced" && (typeof (e as { typeTag?: unknown }).typeTag !== "string" || !Array.isArray((e as { zones?: unknown }).zones) || (e as { uniqueByName?: unknown }).uniqueByName !== true)) {
                add(id, `freeSummonFromHand event:"ownFieldMagicPlaced" の typeTag / zones / uniqueByName:true が未指定: ${String(e.id)}`)
            }
            if (e.kind === "freeSummonFromHand" && e.event !== "ownLifeLost" && e.event !== "ownSpiritDestroyed" && (e.cause !== undefined || e.condition !== undefined || (e.phaseTurn !== undefined && e.event !== "opponentBattlerSummonedOrKourined" && e.event !== "anyChangeResolved" && e.event !== "ownSoulCoreToReserve" && e.event !== "ownFlipped"))) {
                add(id, `freeSummonFromHand の cause / phaseTurn / condition は対応 event 限定: ${String(e.id)}`)
            }
            // 転醒編の手札誘発召喚5枝（F52B-4・16・21／F53B-5／F55C-2）：共通欄はすべて必須で、枝ごとに beforeSummon / then / uniqueByName が決まる
            if (e.kind === "freeSummonFromHand" && (e.event === "opponentKourined" || e.event === "ownFamilySpiritFlippedOrLeftByOpponent" || e.event === "ownCountIncreased" || e.event === "ownFlipped" || e.event === "anyFlipped")) {
                const raw = e as { zones?: unknown; pay?: unknown; beforeSummon?: { kind?: unknown; nameContains?: unknown }; then?: unknown; uniqueByName?: unknown; family?: unknown; countAtLeast?: unknown; subject?: { family?: unknown; onlyColor?: unknown; types?: unknown }; phaseTurn?: unknown; kinds?: unknown }
                const wantBefore = e.event === "opponentKourined" ? "eventSpiritStillOnField" : e.event === "ownFamilySpiritFlippedOrLeftByOpponent" ? "returnOpponentSpiritToDeckBottom" : e.event === "ownCountIncreased" ? "notSummonedNameContainsThisTurn" : "none"
                const wantUnique = e.event === "ownFamilySpiritFlippedOrLeftByOpponent" || e.event === "ownFlipped" || e.event === "anyFlipped"
                const thenOk = e.event === "ownFamilySpiritFlippedOrLeftByOpponent" ? raw.then === null : e.event === "anyFlipped" ? raw.then === null || typeof raw.then === "object" : typeof raw.then === "object" && raw.then !== null
                if (JSON.stringify(raw.zones) !== '["hand"]' || raw.pay === undefined || raw.beforeSummon?.kind !== wantBefore || raw.uniqueByName !== wantUnique || !thenOk) {
                    add(id, `freeSummonFromHand event:"${e.event}" の zones:["hand"] / pay / beforeSummon.kind:"${wantBefore}" / then / uniqueByName:${wantUnique} が不正または未指定: ${String(e.id)}`)
                }
                if (e.event === "ownFamilySpiritFlippedOrLeftByOpponent" && typeof raw.family !== "string") add(id, `freeSummonFromHand event:"ownFamilySpiritFlippedOrLeftByOpponent" の family が未指定: ${String(e.id)}`)
                if (e.event === "ownCountIncreased" && (typeof raw.countAtLeast !== "number" || typeof raw.beforeSummon?.nameContains !== "string")) add(id, `freeSummonFromHand event:"ownCountIncreased" の countAtLeast / beforeSummon.nameContains が未指定: ${String(e.id)}`)
                if (e.event === "ownFlipped" && (typeof raw.subject?.family !== "string" || typeof raw.subject?.onlyColor !== "string" || !Array.isArray(raw.subject?.types) || raw.subject.types.length === 0 || typeof raw.phaseTurn !== "object" || raw.phaseTurn === null)) add(id, `freeSummonFromHand event:"ownFlipped" の subject{family,onlyColor,types} / phaseTurn が未指定: ${String(e.id)}`)
                if (e.event === "anyFlipped" && (!Array.isArray(raw.kinds) || raw.kinds.length === 0)) add(id, `freeSummonFromHand event:"anyFlipped" の kinds が未指定: ${String(e.id)}`)
            }
            if (e.kind === "freeSummonFromHand" && e.event !== "opponentKourined" && e.event !== "ownFamilySpiritFlippedOrLeftByOpponent" && e.event !== "ownCountIncreased" && e.event !== "ownFlipped" && e.event !== "anyFlipped" && e.event !== "ownBraveDestroyedByOpponent" && (e as { beforeSummon?: unknown }).beforeSummon !== undefined) {
                add(id, `freeSummonFromHand の beforeSummon は転醒編の6 event 限定: ${String(e.id)}`)
            }
            if (e.kind === "freeSummonFromHand" && e.event === "ownSpiritDestroyed" && (e.phaseTurn !== undefined || e.condition !== undefined)) {
                add(id, `freeSummonFromHand の phaseTurn / condition は event:"ownLifeLost" 限定: ${String(e.id)}`)
            }
            // kind:"keyword" は keyword 欄そのものが必須（値の検査は checkKeywordLabels が全 kind で見る）
            if (e.kind === "keyword" && !e.keyword) {
                add(id, "kind:\"keyword\" なのに keyword が無い")
            }
            // beforeOwnLifeDamagedFromHand の cause/from は召喚枝の必須軸（既定なし）。破棄枝に付けると無言で無視される
            if (e.kind === "beforeOwnLifeDamagedFromHand") {
                const g = e as { mode?: unknown; cause?: unknown; from?: unknown }
                if (g.mode === "summon") {
                    if (g.cause !== "opponentEffect" && g.cause !== "opponentAny") {
                        add(id, `beforeOwnLifeDamagedFromHand summon 枝は cause: "opponentEffect" | "opponentAny" が必須: ${String(e.id)}`)
                    }
                    if (g.from !== "hand" && g.from !== "handOrTegamoto") {
                        add(id, `beforeOwnLifeDamagedFromHand summon 枝は from: "hand" | "handOrTegamoto" が必須: ${String(e.id)}`)
                    }
                } else if (g.cause !== undefined || g.from !== undefined) {
                    add(id, `beforeOwnLifeDamagedFromHand 破棄枝に cause/from は書けない（召喚枝専用）: ${String(e.id)}`)
                }
            }
            // trigger 名の検証（TriggerEvent と突き合わせ。未登録なら一度も発火しない）
            if (e.kind === "triggered" && (!e.trigger || !VALID_TRIGGERS.has(e.trigger))) {
                add(id, `未知の trigger: ${String(e.trigger)}`)
            }
            // イベント対象を行動に渡すか（triggers.ts）。書き忘れると「新たに選ぶ」行動がアタッカー等に当たる
            if (
                e.kind === "triggered" &&
                (e.trigger === "onBlock" || e.trigger === "onBlocked" || e.trigger === "onBattleStart" || e.trigger === "onBattleResolve" || e.trigger === "onBattleEnd") &&
                e.eventTarget !== "use" &&
                e.eventTarget !== "ignore"
            ) {
                add(id, `eventTarget（"use" | "ignore"）が未指定: ${String(e.id)}`)
            }
            if (e.kind === "triggered" && (e as Record<string, unknown>)["alsoOnSwapFrom"] !== undefined) {
                const zones = (e as Record<string, unknown>)["alsoOnSwapFrom"]
                if ((e.trigger !== "onSummon" && e.trigger !== "onAttack") || !Array.isArray(zones) || zones.length === 0) {
                    add(id, `alsoOnSwapFrom は trigger:"onSummon" または "onAttack" に空でない配列でのみ書ける: ${String(e.id)}`)
                }
            }
            if (e.kind === "triggered" && (e as Record<string, unknown>)["alsoOnKansouSwapOut"] !== undefined) {
                if (e.trigger !== "onSummon") {
                    add(id, `alsoOnKansouSwapOut は trigger:"onSummon" でのみ書ける: ${String(e.id)}`)
                }
            }
            // 『』カテゴリと trigger の一致（SEMANTICS_AUDIT.md §3.17）
            if (e.kind === "triggered" && e.trigger && !QUOTE_MISMATCH_KNOWN.has(e.id ?? "")) {
                const words = TRIGGER_QUOTE_WORDS[e.trigger]
                if (words) {
                    const quoted = (c.effect ?? "").match(/『[^』]*』/g)?.join("") ?? ""
                    if (!words.some((w) => quoted.includes(w))) {
                        add(
                            id,
                            `trigger "${e.trigger}"（${e.id}）に対応する『』が印刷テキストに無い。` +
                                `『』はカテゴリなので、該当しないなら kind:"fieldEvent" / kind:"step" へ振り分ける（SEMANTICS_AUDIT.md §3.17）`,
                        )
                    }
                }
            }
            if (
                e.kind === "effectGrant" &&
                (!e.granted?.trigger || !VALID_TRIGGERS.has(e.granted.trigger))
            ) {
                add(id, `未知の granted.trigger: ${String(e.granted?.trigger)}`)
            }
        }

        // action.type がハンドラに登録されているか（未登録なら対戦中にクラッシュする）
        const actions: { type?: unknown; trigger?: unknown }[] = []
        collectActions(c.effects, actions)
        for (const a of actions) {
            if (typeof a.type !== "string") {
                add(id, "action に type が無い")
            } else if (!VALID_ACTIONS.has(a.type)) {
                add(id, `未登録の action.type: "${a.type}"（ハンドラが無いため実行時にクラッシュする）`)
            }
            // settleDerived の separateAfterCommit はエンジン内部専用（#885）。
            // 効果の出口から積んだフレームだけが立てる。カードデータに書かれると
            // 区切りの settleDerived でも出口の分離が走ってしまうため、ここで落とす
            if (a.type === "settleDerived" && (a as { separateAfterCommit?: unknown }).separateAfterCommit !== undefined) {
                add(id, `settleDerived の separateAfterCommit はエンジン内部専用でカードデータには書けない（#885。効果の出口から積んだフレームだけが立てる）`)
            }
            // 「XのときA。この効果発揮後、B」は条件 X が B まで掛かる（確定規則・Q17104・Q1006）。
            // A が全部 if の外に B が出ていると、条件を満たさなくても B が起きる
            if (a.type === "sequence") {
                const steps = (a as { actions?: { type?: unknown; cond?: unknown; else?: unknown }[] }).actions ?? []
                const at = steps.findIndex((x) => x.type === "settleDerived")
                if (at > 0 && at < steps.length - 1 && steps.slice(0, at).every((x) => x.type === "if" && x.cond !== undefined && x.else === undefined)) {
                    add(id, `「この効果発揮後」の続きが条件（if）の外にある。条件は続きまで掛かるので、settleDerived と続きも then の中に入れる（Q17104）`)
                }
            }
            // timedEffect の suppressTrigger.trigger・nexus の組み合わせも検証する（未登録や無効な軸は無言で効かない）
            if (a.type === "timedEffect") {
                const te = a as { all?: unknown; target?: unknown; content?: { type?: unknown; trigger?: unknown; nexus?: unknown; up?: unknown; upCounter?: unknown; by?: unknown }[] }
                // 受けられない duration・target と content の組み合わせは無言で不発になる（#2125）
                const comboError = timedEffectComboError(a as never)
                if (comboError) add(id, comboError)
                // target:"braveHost" は placeUnblockable だけが読む。ほかの内容に書くと対象を引けずに黙って空振りする
                if (te.target === "braveHost" && (te.content ?? []).some((x) => x.type !== "unblockable")) {
                    add(id, `timedEffect の target:"braveHost" は content が unblockable だけのときに使える`)
                }
                for (const x of te.content ?? []) {
                    if (x.type === "suppressTrigger" && (typeof x.trigger !== "string" || !VALID_TRIGGERS.has(x.trigger))) {
                        add(id, `未知の trigger（suppressTrigger）: ${String(x.trigger)}`)
                    }
                    if ((x.type === "level" || x.type === "levelCostUp") && x.nexus === true && te.all !== true) {
                        add(id, `timedEffect の ${String(x.type)} で nexus:true を使うときは all:true が必須`)
                    }
                    if (x.type === "funsaiMillBonusPerSymbol" && (typeof (x as { color?: unknown }).color !== "string" || !VALID_COLORS.has((x as { color: string }).color))) {
                        add(id, `timedEffect の funsaiMillBonusPerSymbol は color が必須`)
                    }
                    if (x.type === "effectIndestructible" && x.by !== "opponent" && x.by !== "any") {
                        add(id, `timedEffect の effectIndestructible は by: "opponent" | "any" が必須（既定値なし）`)
                    }
                    if (x.type === "lifeLossDeckExcludeGuard") {
                        const g = x as { count?: unknown; color?: unknown; sourceCardId?: unknown; recordId?: unknown }
                        if (typeof g.count !== "number" || g.count < 1) add(id, `timedEffect の lifeLossDeckExcludeGuard は count（1以上）が必須`)
                        if (typeof g.color !== "string" || !VALID_COLORS.has(g.color)) add(id, `timedEffect の lifeLossDeckExcludeGuard は color が必須`)
                        if (g.sourceCardId !== id) add(id, `timedEffect の lifeLossDeckExcludeGuard の sourceCardId はこのカード自身（${id}）が必須`)
                        if (g.recordId !== undefined) add(id, `timedEffect の lifeLossDeckExcludeGuard の recordId は置く時点で採番するのでカードデータに書かない`)
                    }
                    if (x.type === "level" && x.nexus === true && (x.up !== undefined || x.upCounter !== undefined)) {
                        add(id, `timedEffect の level（nexus:true）では up／upCounter は使えない`)
                    }
                }
            }
        }

        // --- lendSelfThisTurn（マジックの一時継続効果貸与）の検査 ---
        // TURN_EFFECT_SOURCES.md §2.2 / §4.1。どちらもエラーが出ずに「無言で壊れる」ため、
        // 実行時ではなくここで落とす
        if (actions.some((a) => a.type === "lendSelfThisTurn")) {
            checkLentEffects(c, add)
        }

        // --- costMod mode:"set"（コスト置換）の検査 ---
        checkPlaceCoresAxes(c, add)
        checkRecordScopeConsumers(c, add)
        checkRevealedRestBeforeIf(c, add)
        checkRecordScopeWriters(c, add)
        checkCostSetEffects(c, add)
        checkKidoEffects(c, add)
        checkBurstByOpponentEffectOnly(c, add)
        checkBurstEventValues(c, add)
        checkKeywordGrantForms(c, add)
        checkInnerDiscriminators(c, add)
        checkKeywordLabels(c, add)
        checkKeywordHeadings(c, add)
        checkNewPartAxes(c, add)
        checkKourinText(c, add)
        checkEffectPayText(c, add)
        checkGrandwalkerCoreText(c, add)
        checkKeywordEntryAxes(c, add)
        checkReviveOnDestroyAxes(c, add)

        // --- TargetFilter（旧フィールド残存・未知の軸・無視される軸）の検査 ---
        checkTargetFilters(id, actions, add)

        // --- pay の cost/then が判定表にある type か ---
        checkPayActions(id, c.effects, add, c.levels)
        checkActivatedPaySharedRange(c, cards, add)
        checkBlockConstraints(id, c.effects, add)
        checkFieldEventSubjects(id, c.effects, add)
        checkGrantFilters(id, c.effects, add)
        checkConditionFilters(id, c.effects, add)
        checkTimedCounters(id, c.effects, add)
        checkPayGates(c, add)

        // --- 絞り込みの欄の軸名（count の中・globalConstraint の ownBattler／uTriggerHitting 等）---
        // summonCondition（IfCond）にも count が書けるのでそちらも見る
        checkFilterAxes(id, c.effects, add)
        if (c.summonCondition !== undefined) checkFilterAxes(id, c.summonCondition, add)

        // 効果テキストがあるのに effects が空 = 未構造化（エラーではないので数えない）
    }

    return issues
}

// 「実装はあるのに、どのカードのデータからも使われていない action」を洗い出す。
//
// validate:gaps が「データにあるのにコードが無い」を見るのに対し、こちらは**逆方向**。
// 実装を別の器へ移し替えたときに旧実装が残りがちで、実際 bpBuffAllByArmorColors は
// aura 方式へ移行した後も4か月ほど残っていた（2026-08-10 に削除）。
//
// 内部専用（エンジンが中断・再開のために自分で積むもの）は正当なので除外する。
// 一覧はここに手写しせず、型宣言（server/src/types/internalAction.ts の InternalAction）
// から読む。カードデータに書けないことはカードの型検査（check-card-types）が落とす（#1453）。
const INTERNAL_ACTIONS = (() => {
    const src = fs.readFileSync(path.resolve(__dirname, "..", "server", "src", "types", "internalAction.ts"), "utf-8")
    const types = new Set<string>()
    for (const m of src.matchAll(/type: "([A-Za-z]+)"/g)) if (m[1]) types.add(m[1])
    if (types.size === 0) throw new Error("validate-cards: internalAction.ts から内部専用の種別を読めません")
    return types
})()

// 器の PR とカード移行の PR を分けるため（REFACTOR_PLAN §2.2）、器だけ入った時点ではまだ未使用になる。移行の PR で必ず消す
const SYMBOLLESS_VERIFIED = new Set<string>(["PB13-05", "P17-06", "CB10-013", "BS52-X08", "BS53-CP09", "BS53-CP10", "BS53-CP11", "BS53-CP12", "BS55-TCP10_B", "CB15-XX01"]) // BS53-CP09〜12・BS55-TCP10_B＝シンボルを持たない創界神ネクサス（staging の symbol は []）
const AWAITING_MIGRATION = new Set<string>([
    "tenshin",
    // 転醒編のカード（SD55-006・SD55-X01・BS52-RV006 ほか）で使う
    "addCount",
    "flip",
])
// standard 版（26系カード）から持ち込んだエンジンの語彙で、旧カードからは呼ばれないもの。
// 一覧はここに手写しせず、型宣言（server/src/types/standardAction.ts の StandardOnlyAction）から読む（#1463）
const STANDARD_ACTIONS = (() => {
    const src = fs.readFileSync(path.resolve(__dirname, "..", "server", "src", "types", "standardAction.ts"), "utf-8")
    const types = new Set<string>()
    for (const m of src.matchAll(/type: "([A-Za-z]+)"/g)) if (m[1]) types.add(m[1])
    if (types.size === 0) throw new Error("validate-cards: standardAction.ts から standard 版の種別を読めません")
    return types
})()

// declared は declare の then の中でだけ置き換わる。外に書くと絞り込みが何も絞らずに通る（DECLARE_UNIFY §1）
export function findStrayDeclared(cards: CardData[]): { cardId: string; message: string }[] {
    const out: { cardId: string; message: string }[] = []
    const walk = (o: unknown, cardId: string, inside: boolean): void => {
        if (Array.isArray(o)) {
            for (const x of o) walk(x, cardId, inside)
            return
        }
        if (o === null || typeof o !== "object") return
        const r = o as Record<string, unknown>
        if ("declared" in r && !inside) out.push({ cardId, message: "declared は declare の then の中にだけ書ける" })
        for (const [k, v] of Object.entries(r)) walk(v, cardId, inside || (r["type"] === "declare" && k === "then"))
    }
    for (const c of cards) walk(c.effects, c.cardId, false)
    return out
}

// 「この効果でBP0になったとき破壊する」の destroy に、BP0を条件に破壊した印が無い（印を読む BS46-X05 が働かない。Q7536。12-30 に116か所の付け忘れ）
export function findUnmarkedBpZeroDestroy(cards: CardData[]): { cardId: string; message: string }[] {
    const out: { cardId: string; message: string }[] = []
    for (const c of cards) {
        for (const e of c.effects) {
            const recordsZero = JSON.stringify(e).includes('"onlyRecordNewlyZero":true')
            const zeroEvent = e.kind === "fieldEvent" && e.event.includes("BpReachedZero")
            if (!recordsZero && !zeroEvent) continue
            JSON.stringify(e, (_key, o) => {
                const hitsZero = o?.type === "destroy" && ((recordsZero && o.filter?.lastTarget === true) || (zeroEvent && o.filter?.eventTargets === true))
                if (hitsZero && o.bpZeroDestroy !== true) out.push({ cardId: c.cardId, message: `${e.id}：BP0になったものを破壊する destroy に bpZeroDestroy:true が無い` })
                return o
            })
        }
    }
    return out
}

// simultaneous の中は draw{count:数}＋destroyGrandwalker{count:数} の組、destroy{all}・destroy{target:"self"}・destroy{side:"own", count:数}・相手側を選ぶ destroy{count:数}・相手のネクサスを選ぶ destroy{nexus:"only", count:数}・if の then の destroyBrave（単体選択）・if の then の destroy{nexus:"only", count:数}・if の then の相手側を選ぶ destroy{count:数}・exhaust{count:数}・return メンバー・if の then の timedEffect{side:own,count:1}だけ（それ以外はハンドラが発揮しない）
export function findBadSimultaneous(cards: CardData[]): { cardId: string; message: string }[] {
    const out: { cardId: string; message: string }[] = []
    const walk = (o: unknown, cardId: string): void => {
        if (Array.isArray(o)) {
            for (const x of o) walk(x, cardId)
            return
        }
        if (o === null || typeof o !== "object") return
        const r = o as Record<string, unknown>
        if (r["type"] === "simultaneous") {
            const acts = (r["actions"] as Record<string, unknown>[] | undefined) ?? []
            // 「先に対象を全部決めて、まとめて解決する」組はメンバー単体でなく組で見る
            // （draw＋創界神破壊 F5253-24／デッキ下戻し＋創界神破壊＋timedEffect SD56-RV010。
            // 形の列挙は simultaneousPickFirstMembers.ts が正）
            const isPickFirst = pickFirstMembers(r as never) !== null
            for (const a of isPickFirst ? [] : acts) {
                const thenObj = a["then"] as Record<string, unknown> | undefined
                const ok = (a["type"] === "destroy" && (((a["target"] === "self" || a["all"] === true || (a["side"] === "own" && typeof a["count"] === "number")) && !a["nexus"]) ||
                    (a["nexus"] === "only" && a["all"] === true && a["side"] === undefined && a["anySide"] !== true && a["filter"] === undefined) ||
                    (a["nexus"] === "only" && a["side"] === undefined && typeof a["count"] === "number" && a["filter"] === undefined && a["eachFilter"] === undefined && a["countCounter"] === undefined && a["anySide"] !== true && a["chooserIsTarget"] !== true && a["upTo"] !== true && a["lowestCost"] !== true && a["highestCost"] !== true && a["highestCores"] !== true && a["lowestCores"] !== true && a["kindSwitch"] === undefined && a["levelFilter"] === undefined) ||
                    (!a["nexus"] && a["side"] === undefined && typeof a["count"] === "number" && a["anySide"] !== true && a["eachFilter"] === undefined && a["countCounter"] === undefined && a["countPerOpponentTrashMagicColors"] !== true && a["chooserIsTarget"] !== true && a["upTo"] !== true && a["lowestCost"] !== true && a["highestCost"] !== true && a["highestCores"] !== true && a["lowestCores"] !== true && a["kindSwitch"] === undefined)))
                    || (a["type"] === "destroyGrandwalker" && a["all"] === true)
                    || (a["type"] === "destroyBrave" && a["side"] === undefined && a["allHosts"] !== true && a["allBraves"] !== true && a["recordHost"] !== true)
                    || (a["type"] === "removeOneOfAnyType" && a["mode"] === "destroy" && Array.isArray(a["types"]) && ((a["types"].length === 1 && a["types"][0] === "brave") || (a["types"].length === 2 && a["types"].includes("spirit") && a["types"].includes("nexus"))) && a["imajinOnly"] !== true && a["maxBpFromSelf"] !== true && a["sameColorAsEventSubject"] !== true && a["colors"] === undefined && (a["count"] === undefined || a["count"] === 1) && a["countCounter"] === undefined && a["all"] !== true)
                    || (a["type"] === "if" && a["else"] === undefined && thenObj?.["type"] === "removeOneOfAnyType" && thenObj["mode"] === "destroy" && Array.isArray(thenObj["types"]) && ((thenObj["types"].length === 1 && thenObj["types"][0] === "brave") || (thenObj["types"].length === 2 && thenObj["types"].includes("spirit") && thenObj["types"].includes("nexus"))) && thenObj["imajinOnly"] !== true && thenObj["maxBpFromSelf"] !== true && thenObj["sameColorAsEventSubject"] !== true && thenObj["colors"] === undefined && (thenObj["count"] === undefined || thenObj["count"] === 1) && thenObj["countCounter"] === undefined && thenObj["all"] !== true)
                    || (a["type"] === "if" && a["else"] === undefined && thenObj?.["type"] === "destroyBrave" && thenObj["side"] === undefined && thenObj["allHosts"] !== true && thenObj["allBraves"] !== true && thenObj["recordHost"] !== true)
                    || (a["type"] === "if" && a["else"] === undefined && thenObj?.["type"] === "destroy" && thenObj["nexus"] === "only" && thenObj["side"] === undefined && typeof thenObj["count"] === "number" && thenObj["filter"] === undefined && thenObj["eachFilter"] === undefined && thenObj["countCounter"] === undefined && thenObj["anySide"] !== true && thenObj["chooserIsTarget"] !== true && thenObj["upTo"] !== true && thenObj["lowestCost"] !== true && thenObj["highestCost"] !== true && thenObj["highestCores"] !== true && thenObj["lowestCores"] !== true && thenObj["kindSwitch"] === undefined && thenObj["levelFilter"] === undefined)
                    || (a["type"] === "if" && a["else"] === undefined && thenObj?.["type"] === "destroy" && thenObj["all"] === true && !thenObj["nexus"])
                    || (a["type"] === "if" && a["else"] === undefined && thenObj?.["type"] === "destroy" && thenObj["all"] !== true && !thenObj["nexus"] && thenObj["side"] === undefined && typeof thenObj["count"] === "number" && thenObj["anySide"] !== true && thenObj["eachFilter"] === undefined && thenObj["countCounter"] === undefined && thenObj["countPerOpponentTrashMagicColors"] !== true && thenObj["chooserIsTarget"] !== true && thenObj["upTo"] !== true && thenObj["lowestCost"] !== true && thenObj["highestCost"] !== true && thenObj["highestCores"] !== true && thenObj["lowestCores"] !== true && thenObj["kindSwitch"] === undefined)
                    || (a["type"] === "exhaust" && typeof a["count"] === "number" && a["all"] !== true && a["anySide"] !== true && a["upTo"] !== true && a["nexus"] === undefined && a["nexusOnly"] !== true && a["target"] === undefined && a["side"] === undefined && a["chooserIsTarget"] !== true && a["budget"] === undefined && a["countCounter"] === undefined && a["countFromBofu"] !== true && a["viaKyoshu"] !== true && a["untilRefreshedCount"] === undefined && a["noRefreshUntilOwnEndSteps"] === undefined && a["excludeIds"] === undefined && a["excludeTarget"] !== true)
                    || (a["type"] === "return" && a["to"] === "deckBottom" && a["leaveCount"] === true)
                    || (a["type"] === "return" && a["to"] === "deckBottom" && a["nexus"] === "only" && a["side"] === undefined && a["all"] !== true && a["anySide"] !== true && a["upTo"] !== true && typeof a["count"] === "number")
                    || (a["type"] === "return" && a["to"] === "hand" && typeof a["count"] === "number" && a["all"] !== true && a["target"] === undefined && (a["side"] === undefined || a["side"] === "own"))
                    || (a["type"] === "return" && (a["to"] === "deckTop" || a["to"] === "deckBottom") && typeof a["count"] === "number" && a["all"] !== true && a["target"] === undefined && a["side"] === undefined && a["anySide"] !== true && a["upTo"] !== true && a["nexus"] === undefined && a["chooserIsTarget"] !== true && a["leaveCount"] !== true && a["budget"] === undefined && a["countCounter"] === undefined)
                    || (a["type"] === "if" && thenObj?.["type"] === "return")
                    || a["type"] === "endBattle"
                    || (a["type"] === "if" && a["else"] === undefined && thenObj?.["type"] === "timedEffect" && thenObj["side"] === "own" && thenObj["count"] === 1 && thenObj["all"] !== true && thenObj["target"] === undefined)
                    || (a["type"] === "refresh" && a["all"] !== true && a["anySide"] !== true && a["target"] === undefined && a["eventTargetOnly"] !== true && a["upTo"] !== true && a["countCounter"] === undefined && (a["count"] === undefined || typeof a["count"] === "number") && a["thenLevelUpThisTurn"] !== true && a["thenBpIfCombined"] === undefined && a["thenCantAttackThisTurn"] !== true && a["recordOnlyRefreshed"] !== true)
                    || (a["type"] === "if" && a["else"] === undefined && thenObj?.["type"] === "refresh" && thenObj["all"] !== true && thenObj["anySide"] !== true && thenObj["target"] === undefined && thenObj["eventTargetOnly"] !== true && thenObj["upTo"] !== true && thenObj["countCounter"] === undefined && (thenObj["count"] === undefined || typeof thenObj["count"] === "number") && thenObj["thenLevelUpThisTurn"] !== true && thenObj["thenBpIfCombined"] === undefined && thenObj["thenCantAttackThisTurn"] !== true && thenObj["recordOnlyRefreshed"] !== true)
                    || (a["type"] === "moveCards" && a["dest"] === "summon" && (a["from"] === "hand" || a["from"] === "trash") && a["count"] === 1 && a["picks"] === undefined && a["alsoFrom"] === undefined && a["combineToEach"] === undefined && a["side"] === undefined && a["chooserIsTarget"] !== true && a["pay"] === "free")
                    || (a["type"] === "placeCores" && a["from"] === "void" && a["to"] === "spirit" && (a["target"] === undefined || a["target"] === "one") && typeof a["count"] === "number" && a["targets"] === undefined && a["targetsCounter"] === undefined && a["anyField"] !== true && a["anySide"] !== true && a["spread"] !== true && a["upTo"] !== true && a["fillTo"] === undefined && a["upToLevel"] === undefined && a["andThen"] === undefined)
                    || (a["type"] === "if" && a["else"] === undefined && thenObj?.["type"] === "placeCores" && thenObj["from"] === "void" && thenObj["to"] === "spirit" && (thenObj["target"] === undefined || thenObj["target"] === "one") && typeof thenObj["count"] === "number" && thenObj["targets"] === undefined && thenObj["targetsCounter"] === undefined && thenObj["anyField"] !== true && thenObj["anySide"] !== true && thenObj["spread"] !== true && thenObj["upTo"] !== true && thenObj["fillTo"] === undefined && thenObj["upToLevel"] === undefined && thenObj["andThen"] === undefined)
                if (!ok) out.push({ cardId, message: "simultaneous の中には destroy{all}・destroy{target:self}・destroy{side:own,count:数}・相手側を選ぶ destroy{count:数}・相手のネクサスを選ぶ destroy{nexus:only,count:数}・if の then の destroyBrave（単体選択）・if の then の destroy{nexus:only,count:数}・if の then の相手側を選ぶ destroy{count:数}・相手側を選ぶ exhaust{count:数}・自分のスピリットを選ぶ refresh・moveCards{from:hand|trash,dest:summon,count:1}・placeCores{from:void,to:spirit,target:one,count:数} と return メンバー（return{to:deckBottom,leaveCount}・if の then の return） だけ書ける" })
            }
        }
        for (const v of Object.values(r)) walk(v, cardId)
    }
    for (const c of cards) walk(c.effects, c.cardId)
    return out
}

// data/staging（Wiki からの取り込み元）と data/cards の reduction の突き合わせ。
//
// **なぜ必要か**: カードの投入は staging を元に単体ファイルへ写して作るため、
// 写す段階で欄が落ちても、staging と突き合わせない限り気づかない。
// #919 では staging 生成時に軽減の「極」が落ち、写した BS29 の21枚すべてに広がった。
// staging と cards が食い違うものはここで落とす。なお生成時の欠落そのものは
// scripts/fetch_wiki_cards.py の未解釈文字チェック（知らないシンボル文字を無言で
// 落とさない）と、取り込み時の --verify で防ぐ側の話で、この検査は変換のズレを見る。
export function findStagingReductionMismatches(cards: CardData[]): ValidationIssue[] {
    const issues: ValidationIssue[] = []
    const byId = new Map(cards.map((c) => [c.cardId, c]))
    const stagingDir = path.resolve(__dirname, "../data/staging")
    const files: string[] = []
    for (const dir of [stagingDir, path.join(stagingDir, "bsc-pre")]) {
        if (!fs.existsSync(dir)) continue
        for (const f of fs.readdirSync(dir)) if (f.endsWith(".json")) files.push(path.join(dir, f))
    }
    for (const file of files) {
        let data: unknown
        try {
            data = JSON.parse(fs.readFileSync(file, "utf-8"))
        } catch {
            continue
        }
        if (!Array.isArray(data)) continue
        for (const entry of data as { cardId?: unknown; reduction?: unknown }[]) {
            if (typeof entry?.cardId !== "string" || !Array.isArray(entry.reduction)) continue
            const card = byId.get(entry.cardId)
            if (!card) continue
            if (JSON.stringify(entry.reduction) !== JSON.stringify(card.reduction ?? [])) {
                issues.push({
                    cardId: entry.cardId,
                    message: `${card.name}: staging (${path.basename(file)}) の reduction ${JSON.stringify(entry.reduction)} が data/cards の ${JSON.stringify(card.reduction ?? [])} と食い違う（取り込み時の欠落・ズレ）`,
                })
            }
        }
    }
    return issues
}

export function findUnusedActions(cards: CardData[]): string[] {
    const used = new Set<string>()
    const walk = (o: unknown): void => {
        if (Array.isArray(o)) {
            for (const x of o) walk(x)
            return
        }
        if (o !== null && typeof o === "object") {
            const t = (o as { type?: unknown }).type
            if (typeof t === "string" && VALID_ACTIONS.has(t)) used.add(t)
            for (const v of Object.values(o)) walk(v)
        }
    }
    for (const c of cards) walk(c.effects)
    return [...VALID_ACTIONS]
        .filter((a) => !used.has(a) && !INTERNAL_ACTIONS.has(a) && !AWAITING_MIGRATION.has(a) && !STANDARD_ACTIONS.has(a))
        .sort()
}

// 単体実行時のエントリポイント
// 効果エントリの**トップレベルのキー**が、その kind の型（server/src/type.ts の EffectDef）に
// 宣言されているかを検査する。
//
// **なぜ必要か**: カードデータは型検査の外にあるので、型に無いキーを書いても誰も気づかない。
// 実装はそのキーを読まないため、書いた条件が**無言で消える**。実際に2件見つかった（2026-08-24）:
//   - BS09-060 緑翼の大樹Lv2  bofuChooserSelf に "phase" → ステップ限定が効かず常時発揮
//   - SD02-011 獣皇子バハムンド magicRestriction に "phaseTurn"（正しくは phase + turn）
//     → 『自分のアタックステップ』限定が効かず常時発揮（テストもその状態を固定していた）
// type.ts を正として読むので、型を直せば検査も自動で追随する（陳腐化しない）。
export function findUndeclaredEffectKeys(cards: CardData[]): { cardId: string; message: string }[] {
    const declared = EFFECT_DEF_DECLARED
    const issues: { cardId: string; message: string }[] = []
    for (const card of cards) {
        for (const effect of (card.effects ?? []) as unknown as Record<string, unknown>[]) {
            const kind = String(effect["kind"] ?? "")
            if (kind === "handActivated" && card.type !== "magic" && effect["asSpiritEffect"] !== true) issues.push({ cardId: card.cardId, message: `${card.name}: マジック以外の【アクセル】に asSpiritEffect が無い（マジックの効果として扱われる）` })
            const keys = declared.get(kind)
            if (!keys) continue // 未知の kind は既存の検査が拾う
            for (const key of Object.keys(effect)) {
                if (key === "id" || key === "kind") continue
                if (keys.has(key)) continue
                if (key === "ability" && card.nexusKind === "grandwalker") continue // GrandwalkerEffectDef の必須の欄（checkGrandwalker が中身を見る）
                if (key === "ability" && card.braveKind === "saga" && Array.isArray(effect["hostKinds"]) && effect["hostKinds"].includes("grandwalker")) continue // SagaBraveEffectDef の必須の欄（checkSagaBrave が中身を見る）
                if (key === "hostKinds" && effect["whileCombined"] !== undefined) continue // WithBraveHostKinds が whileCombined に載せる欄（checkSagaBrave 等が見る）
                issues.push({
                    cardId: card.cardId,
                    message: `${card.name}: kind:"${kind}" に型宣言の無いキー "${key}" がある（実装は読まないので、この指定は無言で消える）`,
                })
            }
        }
    }
    return issues
}

function main(): void {
    const cards = loadAllCards()
    const issues = validateCards(cards)

    issues.push(...findUndeclaredEffectKeys(cards))
    issues.push(...findStrayDeclared(cards))
    issues.push(...findAccelCostMismatches(cards))
    issues.push(...findBadSimultaneous(cards))
    issues.push(...findUnmarkedBpZeroDestroy(cards))
    issues.push(...findStagingReductionMismatches(cards))
    issues.push(...findUnknownCardNames(cards))
    issues.push(...findFacePairIssues(cards))
    if (KEYWORD_ORDER_PROBLEM !== null) issues.push({ cardId: "(全体)", message: KEYWORD_ORDER_PROBLEM })

    for (const a of findUnusedActions(cards)) {
        issues.push({
            cardId: "(全体)",
            message: `action "${a}" はどのカードにも使われていない（実装だけ残っている可能性。内部専用なら InternalAction（server/src/types/internalAction.ts）へ移す）`,
        })
    }

    console.log(`data/cards/*.json: ${cards.length}枚を検証`)
    console.log(`  照合対象: action ${VALID_ACTIONS.size}種 / keyword ${VALID_KEYWORDS.size}種 / kind ${VALID_KINDS.size}種`)
    if (issues.length === 0) {
        console.log("問題は見つかりませんでした ✅")
        return
    }
    console.log(`\n❌ ${issues.length}件の問題:`)
    for (const i of issues) console.log(`  [${i.cardId}] ${i.message}`)
    process.exitCode = 1
}

if (require.main === module) main()
