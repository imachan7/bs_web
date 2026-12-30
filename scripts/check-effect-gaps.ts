/**
 * 効果実装漏れ検出スクリプト
 *
 * cards.json の各カードについて、テキスト（effect）と構造化データ（effects[]）を
 * 照合し、実装漏れの可能性があるものをレポートする。
 *
 * 検出するパターン:
 *   1. テキストに効果ブロック（Lv…/フラッシュ/メイン）が N 個あるのに
 *      effects[] のエントリ数が N 未満 → 一部ブロック未実装の疑い
 *   2. テキストにキーワード（【神速】等）を「自身が持つ」記法で書いているのに
 *      effects[] に kind:"keyword" が無い
 *   3. card-notes.json で status が unimplemented / partial のカード一覧
 *
 * 使い方:
 *   npx tsx scripts/check-effect-gaps.ts [--json] [--card BS01-016]
 */

import * as fs from "fs"
import * as path from "path"
import { loadAllCards } from "../data/loadCards"

// ---- 型（cards.json の最小構造だけ） ----
interface CardEffect {
    id: string
    kind: string
    keyword?: string
    [key: string]: unknown
}
interface Card {
    cardId: string
    name: string
    type: string
    effect: string
    effects: CardEffect[]
}
interface CardNote {
    status: string
    note: string
}
interface CardNotes {
    version: number
    notes: Record<string, CardNote>
}

// ---- 引数 ----
const args = process.argv.slice(2)
const jsonOutput = args.includes("--json")
// --check: ベースライン（data/effect-gaps-baseline.json）と突き合わせ、
// 「ベースラインに無い新しいギャップ」または「ベースラインにあるのに検出されなくなったもの」があれば
// 終了コード1で落とす。npm run validate:gaps がこれを使う
const checkMode = args.includes("--check")
// --update-baseline: 現在の検出結果でベースラインを作り直す（実装を進めたあとに実行する）
const updateBaseline = args.includes("--update-baseline")
const cardFilter = args.includes("--card")
    ? args[args.indexOf("--card") + 1]
    : null

// ---- データ読み込み ----
const dataDir = path.resolve(__dirname, "..", "data")
const cards = loadAllCards() as unknown as Card[]
const cardNotes: CardNotes = JSON.parse(
    fs.readFileSync(path.join(dataDir, "card-notes.json"), "utf-8")
)

// ---- 1. テキストブロック数 vs effects[] エントリ数 ----

/**
 * テキストから効果ブロックのヘッダ行を抽出する。
 * 例: "Lv1･Lv2『このスピリットのアタック時』"
 *     "フラッシュ："
 *     "メイン："
 */
// 効果ブロックの見出し行にマッチする正規表現。
// 「Lv」で始まるだけでは不十分で、"Lv1のネクサスすべてを破壊する。"（バスターランス）のような
// 本文行まで見出しに数えてしまい、ブロック数が水増しされる（実装済みなのに漏れとして誤検出された）。
// 見出しは Lv指定のあとが装飾（【キーワード】『タイミング』／：フラッシュ）だけで終わる行に限る。
const BLOCK_HEADER_RE =
    /^(?:(?:フラッシュ|メイン)：?$|Lv\d(?:[･・/]Lv\d)*(?:：フラッシュ)?(?:\s*(?:【[^】]*】|『[^』]*』|[/･・]))*\s*$)/

// ブレイヴの【合体時】で始まる段落も効果の1ブロックとして数える（#883）。
// 「合体条件：」の行は【合体時】で始まらないので数えない。
// Lv行に付いた【合体時】（例: Lv2【合体時】『...』）は上の正規表現で既に数えているので、
// ここでは行頭が【合体時】のものだけを足す（二重計上しない）。
// 行中で言及しているだけのもの（「【合体時】効果を持つ」「合体時BP+」等）は数えない。
const COMBINED_HEADER_RE = /^【合体時】/

function extractBlockHeaders(text: string): string[] {
    const headers: string[] = []
    // 「Lv1･Lv2」だけの行のすぐ下の「フラッシュ：」は、同じ1つの効果の見出し（SD43-CP01 の【神技】）
    let prevIsLevelOnly = false
    for (const line of text.split("\n")) {
        const trimmed = line.trim()
        if (!trimmed) continue
        const continues = prevIsLevelOnly && /^フラッシュ/.test(trimmed)
        prevIsLevelOnly = /^Lv\d(･Lv\d)*$/.test(trimmed)
        if (!continues && (BLOCK_HEADER_RE.test(trimmed) || COMBINED_HEADER_RE.test(trimmed))) {
            headers.push(trimmed.slice(0, 80))
        }
    }
    return headers
}

/**
 * カテゴリ4（対象レベルの不一致）の既知の誤検出。
 * **実装を読んで正しいと確認したものだけ**をここに入れる。理由を必ず書くこと
 * （「見出し1つに効果が2つぶら下がる」など、見出しとエントリが1対1にならないカード）。
 */
const LEVEL_MISMATCH_VERIFIED: Record<string, string> = {
    "CB10-039": "Lv1･Lv2･Lv3 の召喚を、Lv1･Lv2（「仮面」）と Lv3（039-3 で自分のターンだけ4つの系統に広がる）に分けた（常にどれか1つだけが有効）",
    "BSC23-020": "Lv1･Lv2 のフラッシュ起動を、Lv1（1枚召喚）と Lv2（23-020-3 で3枚まで召喚）の2エントリに分けた（常にどちらか一方だけが有効）",
    "BSC18-004": "Lv1･Lv2･Lv3【オンステージ】を、Lv1（名前指定）と Lv2･Lv3（004-3 で候補が衣装＋シャイニーハーツに広がる）の2エントリに分けた（#1076 設計承認。常にどちらか一方だけが有効）",
    "BS12-X01": "Lv2･Lv3 のシンボル比較を、Lv3 の「比べるときシンボルを足す」込みのエントリ（levels:[3]）と足さないエントリ（levels:[2]）に分けた（2026-11-12。常時のシンボル追加にすると軽減に効いたため）",
    "BS01-099":
        "百識の谷：Lv1のブロックが『ドロー+1』『手札1枚破棄』の2文からなる。ドロー+1は[1,2]、破棄は[1]で正しい",
    "BS05-054":
        "鉄槌のオズワルド：Lv1『ネクサス破壊』とLv2『ネクサス破壊＋相手が手札1枚破棄』を別エントリに分け、レベルごとに片方だけ発火させている",
    "BS07-033":
        "六花の司書長サーガ：Lv1-3の『デッキ1枚破棄でライフを守る』とLv2-3の『破棄したマジックを手札に加える』は同じ1回の破棄を共有するため、1エントリにまとめられない。levels [1] と [2,3] に分け、常にどちらか一方だけが有効になる",
    "BS12-005":
        "星角獣ユニゴーント：Lv1-3の『ブレイヴ無償召喚』とLv2-3の『召喚できたら1ドロー』を分けるため、levels [1] と [2,3] の2エントリに分け、常にどちらか一方だけが有効になる（[2,3]側がthenDrawを持つ）",
    "BS41-053":
        "パイロットペンタン：Lv1･Lv2『アタック/破壊時』の煌臨元追加と、Lv2の『アンプルウィングの下に追加されるときブロックされない』を、自身移動後のLv判定を避けるため levels [1] と [2] に分け、常にどちらか一方だけが有効になる",
    "BS49-042":
        "クリシュナーガ・アルターリース：Lv1･Lv2『召喚時』を Lv1（配置のみ）と Lv2（自分のメインステップかつインディーダ白1色創界神ネクサスがあるとき白マジック全回収＋配置）の2エントリに分けた（常にどちらか一方だけが有効）",
}

/**
 * 見出し行から対象レベルの配列を抽出する。
 * 例: "Lv1･Lv2" -> [1, 2]
 */
function parseLevels(headerText: string): number[] | null {
    if (headerText.includes('フラッシュ') && !headerText.includes('Lv')) return null
    if (headerText.includes('メイン') && !headerText.includes('Lv')) return null
    
    const levels: number[] = []
    const matches = headerText.match(/Lv\d/g)
    if (matches) {
        for (const m of matches) {
            levels.push(parseInt(m.replace('Lv', ''), 10))
        }
    }
    return levels.length > 0 ? levels : null
}

/**
 * テキスト内のキーワード記述を解析し、カード自身が持つキーワードと
 * 他を参照しているだけのキーワードを分離する。
 *
 * 「自身が持つ」判定基準:
 *   - "：フラッシュ【神速】" / "：フラッシュ【覚醒】" → 神速/覚醒
 *   - "【装甲：赤/紫】" のようにコロンで色が続く → 装甲
 *   - "【転召：コスト3以上】" → 転召
 *   - "【粉砕】" / "【呪撃】" / "【光芒】" が Lv行直後にある → 自身が持つ
 *
 * 「参照しているだけ」判定基準:
 *   - "【…】を持つ" / "【…】持ち" → 他のスピリットを参照
 *   - "【…】を与える" / "【…】を付与"
 *   - "種別がLv…以下のスピリット上の【…】" 等
 */

const KEYWORD_MAP: Record<string, string> = {
    "神速": "soku",
    "覚醒": "awaken",
    "装甲": "armor",
    "呪撃": "jugeki",
    "粉砕": "funsai",
    "光芒": "kobo",
    "転召": "tensho",
}

function analyzeKeywords(text: string): {
    selfKeywords: string[] // カード自身が持つキーワード名
    refKeywords: string[] // 参照しているだけのキーワード名
} {
    const selfKws = new Set<string>()
    const refKws = new Set<string>()

    // まず各キーワードの出現箇所を一つずつ判定
    for (const [jpName, engName] of Object.entries(KEYWORD_MAP)) {
        const fullBracket = `【${jpName}` // 【神速 or 【装甲： etc.

        let idx = 0
        while ((idx = text.indexOf(fullBracket, idx)) !== -1) {
            const nextChar = text[idx + fullBracket.length]
            // 【神速】が【神速封印】のような別キーワード名の前方一致を誤検出しないよう、直後が「】」「：」「:」以外ならスキップ
            if (nextChar !== undefined && nextChar !== "】" && nextChar !== "：" && nextChar !== ":") {
                idx += fullBracket.length
                continue
            }
            // この出現の前後のコンテキストを取る
            const before = text.slice(Math.max(0, idx - 30), idx)
            const after = text.slice(idx, Math.min(text.length, idx + 50))

            // 「参照」パターン
            const isRef =
                /【.+?】を持つ/.test(after) ||
                /【.+?】持ち/.test(after) ||
                /【.+?】を与え/.test(after) ||
                /【.+?】を付与/.test(after) ||
                /【.+?】の効果/.test(after) ||
                // ネクサス/マジックの効果文で他者のキーワードに言及
                /持つスピリット/.test(after) ||
                /持つ自分の/.test(after) ||
                /持つ相手の/.test(after) ||
                // 「"【キーワード】…"という効果を与える」パターン（effectGrant/keywordGrant）
                /["”「『]【/.test(before.slice(-5) + after.slice(0, 5)) ||
                /"【/.test(before.slice(-3) + after.slice(0, 3)) ||
                /“【/.test(before.slice(-3) + after.slice(0, 3)) ||
                // 「〜に【キーワード】を与える」の直前に「すべてに」「1体に」等
                /に$/.test(before.trim()) ||
                // 「〜によって」パターン（【呪撃】によって破壊された等）
                /^によって/.test(after.slice(jpName.length + 2).trim()) ||
                // 「〜で」パターン（【粉砕】で相手のデッキを破棄するとき等）
                /^で[相自]/.test(after.slice(jpName.length + 2).trim()) ||
                /^の効果は/.test(after.slice(jpName.length + 2).trim()) ||
                // 「【粉砕】以外の〜」（BS08鳳翼の聖剣Lv2）。**除外の参照**であって自身は持たない。
                // 下の「Lv行の直後の【粉砕】【呪撃】【光芒】は自身が持つ」に先に当たってしまうため、
                // 参照側の判定にここで入れておく（2026-08-24）
                /^以外/.test(after.slice(jpName.length + 2).trim()) ||
                // 「自分のスピリットの【粉砕】/【大粉砕】で破棄するカードを+1枚する」（BS15共通器：粉砕ボーナス系）。
                // 直前が「スピリットの」で終わる＝他のスピリットが持つキーワードへの言及（BS15-048/071）
                /スピリットの$/.test(before.trim()) ||
                // 「自分のスピリットすべての【呪撃】を“〜”に変更する」（BS21-068）。他のスピリットが持つキーワードへの言及
                /すべての$/.test(before.trim())

            // 「自身が持つ」パターン
            const isSelf =
                // フラッシュ【神速】 or フラッシュ【覚醒】
                /フラッシュ【/.test(before + after.slice(0, 10)) ||
                // 【装甲：色】
                (jpName === "装甲" && /【装甲：/.test(after)) ||
                // 【転召：コスト…】
                (jpName === "転召" && /【転召：/.test(after)) ||
                // Lv行の直後に来る【粉砕】【呪撃】【光芒】
                // (effect text format: "Lv1...\n【粉砕】..." or "Lv1...【呪撃】")
                (["粉砕", "呪撃", "光芒"].includes(jpName) &&
                    !/を持つ|持ち|付与|に与え/.test(after))

            if (isRef) {
                refKws.add(engName)
            } else if (isSelf) {
                selfKws.add(engName)
            } else {
                // 曖昧な場合：行のコンテキストで判定
                // Lvヘッダ行に直接含まれている場合は自身が持つ
                const lineStart = text.lastIndexOf("\n", idx)
                const lineEnd = text.indexOf("\n", idx)
                const line = text.slice(
                    lineStart === -1 ? 0 : lineStart,
                    lineEnd === -1 ? text.length : lineEnd
                )
                if (
                    /^Lv/.test(line.trim()) &&
                    !line.includes("を持つ") &&
                    !line.includes("持ち")
                ) {
                    selfKws.add(engName)
                } else {
                    // デフォルトは参照扱い
                    refKws.add(engName)
                }
            }
            idx += fullBracket.length
        }
    }

    return {
        selfKeywords: [...selfKws],
        refKeywords: [...refKws],
    }
}

// ---- 検出実行 ----

interface Gap {
    cardId: string
    name: string
    type: string
    category: "block_count" | "keyword_missing" | "noted" | "level_mismatch"
    detail: string
    textBlocks?: number
    implCount?: number
    noteStatus?: string
    noteText?: string
}

const gaps: Gap[] = []

for (const card of cards) {
    if (cardFilter && card.cardId !== cardFilter) continue

    const text = (card.effect || "").trim()
    if (!text) continue

    // ---- カテゴリ1: テキストブロック数の不足 ----
    const headers = extractBlockHeaders(text)
    const textBlocks = headers.length
    const implCount = card.effects.length

    if (textBlocks > 0 && implCount < textBlocks) {
        // どのブロックが欠けているか推定
        // effects の id からブロック番号を取り出す (例: BS01-016-e1 → e1)
        const implIds = new Set(card.effects.map((e) => e.id))
        const missingHeaders: string[] = []

        // 簡易マッチング: 各ヘッダにe1, e2, ... を対応させて欠けを見つける
        for (let i = 0; i < headers.length; i++) {
            const expectedId = `${card.cardId}-e${i + 1}`
            if (!implIds.has(expectedId)) {
                missingHeaders.push(
                    `e${i + 1}: ${headers[i]}`
                )
            }
        }

        gaps.push({
            cardId: card.cardId,
            name: card.name,
            type: card.type,
            category: "block_count",
            detail:
                `テキスト ${textBlocks} ブロック / 実装 ${implCount} エントリ\n` +
                `  未実装の可能性:\n` +
                missingHeaders.map((h) => `    ${h}`).join("\n"),
            textBlocks,
            implCount,
        })
    }

    // ---- カテゴリ2: キーワード欠落 ----
    const { selfKeywords } = analyzeKeywords(text)
    const implKeywords = new Set(
        card.effects
            .filter((e) => e.kind === "keyword")
            .map((e) => e.keyword)
    )

    // 意図して効果を1つも実装しないカード（card-notes が unimplemented）は、キーワードも書かないのが正しい
    const wholeCardUnimplemented = cardNotes.notes[card.cardId]?.status === "unimplemented"
    for (const kw of selfKeywords) {
        if (!implKeywords.has(kw) && !wholeCardUnimplemented) {
            const jpName =
                Object.entries(KEYWORD_MAP).find(
                    ([, v]) => v === kw
                )?.[0] ?? kw
            gaps.push({
                cardId: card.cardId,
                name: card.name,
                type: card.type,
                category: "keyword_missing",
                detail: `テキストにカード自身の【${jpName}】があるが kind:"keyword"(${kw}) が effects に無い`,
            })
        }
    }

    // ---- カテゴリ4: 対象レベルの不一致 ----
    // 見出しと effects[] を**順序に依存せず**突き合わせる（レベル指定の多重集合を比較する）。
    // 「見出しのi番目＝-e{i+1}」の対応は当てにできない: effects[] がテキスト順に並んでいないカードや、
    // 1つの見出しに複数エントリがぶら下がるカード（百識の谷／魔界元帥ネガプルート）が多数あり、
    // 索引で対応づけると実装が正しいカードまで大量に誤検出する（2026-08-07 に51件中ほぼ全部が誤検出だった）。
    //
    // ⚠️ ここは**検出がゼロになるように維持する**こと。1件でも出ていれば見落としが埋もれる。
    // 実装を確認したうえで誤検出だと判断したものは LEVEL_MISMATCH_VERIFIED に理由つきで登録する。
    if (
        (card.type === "spirit" || card.type === "nexus") &&
        !(card.cardId in LEVEL_MISMATCH_VERIFIED) &&
        // card-notes に「未実装/部分実装」として登録済みのカードはカテゴリ3が拾うので二重に出さない
        !(card.cardId in cardNotes.notes) &&
        // エントリ自体が足りないカードはカテゴリ1が拾う。ここでは「エントリはあるが levels が違う」だけを見る
        !gaps.some((g) => g.cardId === card.cardId && g.category === "block_count")
    ) {
        const expected: string[] = []
        for (const header of headers) {
            const lv = parseLevels(header)
            if (lv) expected.push([...lv].sort().join(","))
        }
        // kind:"levelAs" のように「対象のレベルを書き換える」器は levels を使えないので levels:null が正しく、
        // 代わりに sourceLevels / sourceMinLevel で発生源のレベルを縛る。これらは実効レベルに読み替えて数える
        // （読み替えずに除外すると、見出し側だけが残って「対応するエントリが無い」と誤検出する）
        const cardLevels = (card as unknown as { levels?: { level: number }[] }).levels ?? []
        const cardMaxLevel = cardLevels.reduce((max, lv) => Math.max(max, lv.level), 0)
        const actual: string[] = []
        let skipCard = false
        for (const eff of card.effects) {
            const e = eff as { levels?: number[] | null; sourceLevels?: number[]; sourceMinLevel?: number }
            if (e.sourceLevels !== undefined) {
                actual.push([...e.sourceLevels].sort().join(","))
                continue
            }
            if (e.sourceMinLevel !== undefined) {
                const min = e.sourceMinLevel
                const levels: number[] = []
                for (let lv = min; lv <= cardMaxLevel; lv++) levels.push(lv)
                actual.push(levels.join(","))
                continue
            }
            if (e.levels === null || e.levels === undefined) {
                // levels:null は「常に有効」（貸与された継続効果など）。レベル指定の突き合わせ対象にしない
                skipCard = true
                break
            }
            actual.push([...e.levels].sort().join(","))
        }
        // 判定は「見出しが要求するレベル指定が、実装側にすべて存在するか」（多重集合の包含）。
        // 一致（等号）にすると、見出しとして数えられない【キーワード】ブロックや、
        // 1見出しに複数エントリがぶら下がるカードで、実装側が余って落ちてしまう。
        // 包含なら「テキストが Lv1･Lv2 を要求しているのに [1,2] のエントリが無い」だけを拾える
        const norm = (xs: string[]) => [...xs].sort().join(" / ")
        const remaining = [...actual]
        const missing: string[] = []
        for (const want of expected) {
            const at = remaining.indexOf(want)
            if (at === -1) missing.push(want)
            else remaining.splice(at, 1)
        }
        if (!skipCard && expected.length > 0 && missing.length > 0) {
            {
                gaps.push({
                    cardId: card.cardId,
                    name: card.name,
                    type: card.type,
                    category: "level_mismatch",
                    detail: `テキストの見出しが要求する [${norm(missing)}] に対応する effects エントリが無い（実装の levels は [${norm(actual)}]）`,
                })
            }
        }
    }
}

// ---- カテゴリ3: card-notes.json の未実装/部分実装 ----
for (const [cardId, note] of Object.entries(cardNotes.notes)) {
    if (cardFilter && cardId !== cardFilter) continue
    if (
        note.status === "unimplemented" ||
        note.status === "partial"
    ) {
        const card = cards.find((c) => c.cardId === cardId)
        gaps.push({
            cardId,
            name: card?.name ?? "???",
            type: card?.type ?? "???",
            category: "noted",
            detail: `[${note.status}] ${note.note}`,
            noteStatus: note.status,
            noteText: note.note,
        })
    }
}

// ---- 出力 ----

// 重複排除（同じカードが複数カテゴリに出ることはある）
// カードID順にソート
gaps.sort((a, b) => a.cardId.localeCompare(b.cardId))

// ---- ベースライン照合（--check / --update-baseline） ----
//
// cards.json は tsc の型検査の対象外なので、「効果を書かなかったこと」は型エラーにも smoke 失敗にも
// ならず、全緑をすり抜ける（実際に48枚のマジックと13枚のスピリットが長く見過ごされた）。
// そこで既知のギャップをベースラインに固定し、**増えたら落ちる**ようにする。
interface Baseline {
    _comment: string[]
    known: Record<string, { name: string; textBlocks: number; implCount: number }>
}
const baselinePath = path.join(dataDir, "effect-gaps-baseline.json")

if (updateBaseline) {
    // --check 側（新規ギャップ判定）が card-notes.json 登録済みを除外しているので、こちらも同じ条件で除く。
    // 除かないと、notes で宣言済みのカードがベースラインにも載って**二重に帳簿を持つ**ことになる
    // （2026-09-07 に BS11-X05 魔導双神ジェミナイズで実際に混入した）
    const blocks = gaps.filter((g) => g.category === "block_count" && !(g.cardId in cardNotes.notes))
    const known: Baseline["known"] = {}
    for (const g of blocks.slice().sort((a, b) => a.cardId.localeCompare(b.cardId))) {
        known[g.cardId] = {
            name: g.name,
            textBlocks: g.textBlocks ?? 0,
            implCount: g.implCount ?? 0,
        }
    }
    const prev: Baseline = JSON.parse(fs.readFileSync(baselinePath, "utf-8"))
    const next: Baseline = { _comment: prev._comment, known }
    fs.writeFileSync(baselinePath, `${JSON.stringify(next, null, 4)}\n`)
    console.log(
        `ベースラインを更新しました: ${Object.keys(prev.known).length} 件 → ${Object.keys(known).length} 件`,
    )
    process.exit(0)
}

if (checkMode) {
    const baseline: Baseline = JSON.parse(fs.readFileSync(baselinePath, "utf-8"))
    const detected = new Map(
        gaps.filter((g) => g.category === "block_count").map((g) => [g.cardId, g]),
    )
    // 新規ギャップ：ベースラインにも card-notes.json にも無いのに検出された
    const added = [...detected.keys()].filter(
        (id) => !(id in baseline.known) && !(id in cardNotes.notes),
    )
    // 解消済み：ベースラインにあるのに検出されなくなった（実装した／誤検出が直った）
    const resolved = Object.keys(baseline.known).filter((id) => !detected.has(id))
    // 対象レベルの不一致はベースラインを持たず、**常にゼロ**を維持する（誤検出は
    // LEVEL_MISMATCH_VERIFIED に理由つきで登録する。溜めると本物の見落としが埋もれる）
    const levelMismatches = gaps.filter((g) => g.category === "level_mismatch")
    // キーワード実装漏れも**常にゼロ**を維持する（2026-08-24 に検査対象へ入れた）。
    // それまで --check はこのカテゴリを見ておらず、レポート（gaps:report）にしか出なかったため、
    // 「テキストに【キーワード】があるのに effects に無い」が定型の検証をすり抜けていた。
    // 誤検出なら判定側（isRef のパターン）を直す
    const keywordGaps = gaps.filter((g) => g.category === "keyword_missing")

    if (added.length === 0 && resolved.length === 0 && levelMismatches.length === 0 && keywordGaps.length === 0) {
        console.log(
            `効果実装漏れチェック：新しいギャップはありません（既知 ${Object.keys(baseline.known).length} 件）✅`,
        )
        process.exit(0)
    }
    if (added.length > 0) {
        console.error("")
        console.error("❌ 新しい効果実装漏れが検出されました:")
        for (const id of added) {
            const g = detected.get(id)!
            console.error(`   ${id} ${g.name}（テキスト${g.textBlocks}ブロック / 実装${g.implCount}エントリ）`)
        }
        console.error("")
        console.error("   効果を実装するか、意図的に実装しない場合は data/card-notes.json に理由を書いてください。")
        console.error("   （誤検出であれば npx tsx scripts/check-effect-gaps.ts --update-baseline で追認できます）")
    }
    if (resolved.length > 0) {
        console.error("")
        console.error("❌ ベースラインに残ったままのカードがあります（実装済み or 誤検出の解消）:")
        for (const id of resolved) {
            console.error(`   ${id} ${baseline.known[id]?.name ?? ""}`)
        }
        console.error("")
        console.error("   npx tsx scripts/check-effect-gaps.ts --update-baseline を実行してベースラインを縮めてください。")
    }
    if (keywordGaps.length > 0) {
        console.error("")
        console.error("❌ テキストにあるキーワードが effects に書かれていないカードがあります:")
        for (const g of keywordGaps) {
            console.error(`   ${g.cardId} ${g.name}：${g.detail}`)
        }
        console.error("")
        console.error("   kind:\"keyword\" のエントリを足すか、他カードへの参照の誤検出なら")
        console.error("   scripts/check-effect-gaps.ts の isRef のパターンを直してください。")
    }
    if (levelMismatches.length > 0) {
        console.error("")
        console.error("❌ テキストの見出しと実装の levels が一致しないカードがあります:")
        for (const g of levelMismatches) {
            console.error(`   ${g.cardId} ${g.name}：${g.detail}`)
        }
        console.error("")
        console.error("   levels を直すか、実装を読んで誤検出だと確認できたら")
        console.error("   scripts/check-effect-gaps.ts の LEVEL_MISMATCH_VERIFIED に理由つきで登録してください。")
    }
    console.error("")
    process.exit(1)
}

if (jsonOutput) {
    console.log(JSON.stringify(gaps, null, 2))
} else {
    // ---- サマリー ----
    const blockGaps = gaps.filter((g) => g.category === "block_count")
    const kwGaps = gaps.filter((g) => g.category === "keyword_missing")
    const noteGaps = gaps.filter((g) => g.category === "noted")
    const levelGaps = gaps.filter((g) => g.category === "level_mismatch")

    // 重複しないカードID数
    const uniqueCards = new Set(gaps.map((g) => g.cardId))

    console.log("=" .repeat(60))
    console.log("効果実装漏れ検出レポート")
    console.log("=".repeat(60))
    console.log()
    console.log(`検査対象: ${cardFilter ?? "全カード"} (${cards.length} 枚)`)
    console.log(`問題のあるカード: ${uniqueCards.size} 枚`)
    console.log()
    console.log(
        `  [1] テキストブロック数不足:    ${blockGaps.length} 件`
    )
    console.log(
        `  [2] キーワード実装漏れ:        ${kwGaps.length} 件`
    )
    console.log(
        `  [3] card-notes 既知の未実装:   ${noteGaps.length} 件`
    )
    console.log(
        `  [4] 対象レベルの不一致:        ${levelGaps.length} 件`
    )
    console.log()

    // ---- 詳細 ----
    if (blockGaps.length > 0) {
        console.log("-".repeat(60))
        console.log("[1] テキストブロック数不足")
        console.log(
            "    テキストには複数の効果ブロックがあるが effects[] のエントリが足りない"
        )
        console.log("-".repeat(60))
        for (const g of blockGaps) {
            console.log()
            console.log(`  ${g.cardId} ${g.name} (${g.type})`)
            console.log(`  ${g.detail}`)
        }
        console.log()
    }

    if (kwGaps.length > 0) {
        console.log("-".repeat(60))
        console.log("[2] キーワード実装漏れ")
        console.log(
            "    テキストにカード自身のキーワードがあるが effects[] に無い"
        )
        console.log(
            "    ※ 他カードへの参照（「を持つ」等）は除外済み"
        )
        console.log("-".repeat(60))
        for (const g of kwGaps) {
            console.log()
            console.log(`  ${g.cardId} ${g.name} (${g.type})`)
            console.log(`  ${g.detail}`)
        }
        console.log()
    }

    if (noteGaps.length > 0) {
        console.log("-".repeat(60))
        console.log("[3] card-notes.json 既知の未実装/部分実装")
        console.log("-".repeat(60))
        for (const g of noteGaps) {
            console.log()
            console.log(`  ${g.cardId} ${g.name}`)
            console.log(`  ${g.detail}`)
        }
        console.log()
    }

    if (levelGaps.length > 0) {
        console.log("-".repeat(60))
        console.log("[4] 対象レベルの不一致")
        console.log(
            "    テキストの見出しに記載されたレベルと、実装データの levels が一致していません"
        )
        console.log("-".repeat(60))
        for (const g of levelGaps) {
            console.log()
            console.log(`  ${g.cardId} ${g.name} (${g.type})`)
            console.log(`  ${g.detail}`)
        }
        console.log()
    }

    // ---- カテゴリ1 と 3 で重複するカード ----
    const blockIds = new Set(blockGaps.map((g) => g.cardId))
    const noteIds = new Set(noteGaps.map((g) => g.cardId))
    const blockOnlyIds = [...blockIds].filter((id) => !noteIds.has(id))

    if (blockOnlyIds.length > 0) {
        console.log("=".repeat(60))
        console.log(
            "★ card-notes.json に未登録の実装漏れ候補:"
        )
        console.log(
            "  （以下はカテゴリ1で検出されたが card-notes に記載がないもの）"
        )
        console.log("=".repeat(60))
        for (const id of blockOnlyIds) {
            const g = blockGaps.find((g) => g.cardId === id)!
            console.log(`  ${g.cardId} ${g.name}`)
        }
        console.log()
    }
}
