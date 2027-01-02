// 効果の定義のうち、シンボルを足す・決める・別の色や場のものとして扱う継続効果
import type { AuraCounter, BraveHostKind, CardPick, Color, EffectCounter, FamilyFilter, GrandwalkerPick, Keyword, Phase, ResolvedTargetFilter, SymbolMark, TargetFilter, WhileCombined } from "../type"
import type { SoulCoreZoneCond } from "./soulCoreCond"

export type EffectDefSymbol =
    | {
          // familyFilter の自分のアルティメットの究極シンボルを color のシンボルとしても扱う（SD28-007）。シンボルの数は変えない
          id: string
          kind: "ultimateSymbolAs"
          levels: number[] | null
          whileCombined?: WhileCombined // 【合体時】限定（CP14-X17-3。continuous.ts の entryActive が見る）
          familyFilter?: FamilyFilter // 省略＝自分のアルティメットすべて（P14-X02）
          colorFilter?: Color // 対象のアルティメットの色。省略＝すべての色（BS30-041-3「自分の赤のアルティメット」）
          color: Color
          phaseTurn?: { phase: Phase; turn: "own" | "opponent" | "both" } // 指定時はそのステップの間だけ（BS28-063）
      }
    | ({
          id: string
          kind: "symbolAddGrant" // 盤面シンボル数に反映（2026-09-04確認）
          // 軽減計算にもライフダメージにも効く。symbolFixがある個体では固定値に追加分を加算する（固定値が勝つ既存規則は変えない）
          keyword?: Keyword // 効果の見出しに付くキーワードのラベル（triggered と同型。【連鎖】を含む継続効果＝Q774）
          whileCombined?: WhileCombined
          whileSpirit?: true // ブレイヴがスピリット状態（単独）のときだけ。whileCombinedの逆
          levels: number[] | null
          color: SymbolMark | { anyOf: Color[] } // anyOf は1つのシンボルが持つ色の候補（P17-06。省略時の既定は作らない）。"god"（神シンボル）対応は FCB06-25（CB06-XX01）
          count?: number // 省略時1
          counter?: EffectCounter // 指定時はcountを無視（0なら追加しない）
          max?: number // counter 指定時の上限（BS52-X01-2「最大3個」）
          summonReductionOnly?: true // 召喚の軽減計算の間だけ追加（G47-7・BS47-039）。ライフダメージ等の他のシンボル参照には効かない
          summonedPick?: CardPick // summonReductionOnly と併用し、この条件に合うカードを召喚するときだけ追加する（G47-7・BS47-039）
          phaseTurn?: { phase?: Phase; turn: "own" | "opponent" | "both" } // phase省略＝そのターンの間ずっと
          condition?: { ownFieldHasBraveInSpiritState: true } | { ownBurstSet: true } | { ownMagicUsedThisTurn: CardPick } | { count: EffectCounter; atLeast?: number; atMost?: number } | { combinedWithSymbollessBrave: true } | { selfHasSoulCore: true } | { soulCoreIn: SoulCoreZoneCond } | { ownHandAtMost: number } | { keywordSpirit: { side: "own" | "opponent" | "both"; keyword: Keyword } } | { grandwalkers: GrandwalkerPick } // ownFieldHasBraveInSpiritState＝スピリット状態のブレイヴがいる間。ownMagicUsedThisTurn＝このターンに自分が pick に合うマジックを使用している間。combinedWithSymbollessBrave＝発生源自身がシンボルを持たないブレイヴと合体している間（BS19-040合体時Lv3）。selfHasSoulCore＝発生源自身に[ソウルコア]が置かれている間（SD30-X01-3。symbolAddGrant は entryActive を通らないため continuous.ts の塊で読む）。ownHandAtMost＝自分の手札枚数がこれ以下（BS36-053）。keywordSpirit＝指定陣営のフィールドに指定キーワードを持つスピリットがいる間（BS44-008）。grandwalkers＝条件に合う創界神ネクサスがある間（合体中ブレイヴはホストを参照。BS49-X07）
          uniqueByName?: true // 「この効果は重複しない」：同名の発生源は1回分だけ適用する（BSC28-024-1）
      } & (
          | {
                target: "self" | "ownAll" // self=発生源自身／ownAll=持ち主のスピリットすべて
                filter?: TargetFilter // ownAll・self（合体中ブレイヴのホスト含む）の絞り込み
                alsoGrandwalkers?: GrandwalkerPick // target に加えてこの条件に合う創界神ネクサスすべてにもシンボルを追加する（G47-7・BS47-039）
                creationStoneFilter?: never
            }
          | {
                target: "ownCreationStones" // F54A-1（BS54-001/011/022/031/043 等）：持ち主の条件一致する創界石ネクサスすべてにシンボルを追加する
                creationStoneFilter: { color: Color | "any" } // 必須（既定色を作らない）
                filter?: never
                alsoGrandwalkers?: never
            }
      ))
    | ({
          id: string
          kind: "symbolFix" // 元々持つシンボルの1色目でcount個に固定する（symbols時は複数色配列に固定、copyFromSource時は発生源のシンボルを写す）
          keyword?: Keyword // 効果の見出しに付くキーワードのラベル（【六天連鎖】等）
          whileCombined?: WhileCombined // 【合体時】。合体中のブレイヴ自身の効果（BS50-075）
          hostKinds?: BraveHostKind[] // whileCombined と併用する合体先の種別
          hostFilter?: ResolvedTargetFilter // target:"self" のブレイヴ専用。合体先のいずれかがこれに合うとき、ブレイヴ自身のシンボルを0にする（本来のコスト3以下の合体先・BS50-075）。合わなければ何もしない
          levels: number[] | null
          target: "ownAll" | "self"
          kinds?: ("spirit" | "ultimate")[] // target:"ownAll" の対象種別。省略時はスピリットだけ（BS38-046-2 はアルティメットも）
          filter?: ResolvedTargetFilter // 対象の絞り込み（BS35-049-2 の vanilla・isMaxLevel、BS35-XX02-3 の attackingOnly 等）
          familyFilter?: FamilyFilter
          nameContains?: string // カード名に含む文字列（BS34-039-3）
          orKeyword?: Keyword // familyFilter とOR。このキーワード（ラベル専用の【連鎖】等を含む）を持つスピリットも対象（「系統：「異合」を持つ／【連鎖】を持つ」）
          colorFilter?: Color // target:"ownAll" の絞り。その色を持つスピリットだけ（familyFilterと併用ならAND）
          minCores?: number // target:"ownAll" の絞り。載っているコアがこの数以上のスピリットだけ。毎回の再計算で判定するのでコアが減れば外れる
          minBp?: number // target:"ownAll" の絞り。実効BPがこの値以上のスピリットだけ。毎回の再計算で判定するので下がれば外れる
          condition?: { ownBurstSet: true } | { selfHasSoulCore: true } | { soulCoreIn: SoulCoreZoneCond } | { ownSymbolColorsAtLeast: number } | { ownFieldOnlySelfAndNamed: { nameContains: string } } | { ownSpiritNameCountAtLeast: { nameContains: string; count: number } } | { ownSpiritNameAttacking: string } | { grandwalkers: GrandwalkerPick } | { count: AuraCounter; atLeast: number; atMost?: never } | { count: AuraCounter; atMost: number; atLeast?: number } | { opponentCardMatches: { kinds: ("spirit" | "brave" | "nexus")[]; family: FamilyFilter; printedCostIn: number[] } } | { combinedWithName: string } // ownSpiritNameAttacking＝指定カード名（完全一致・名前扱い込み）の自分のスピリットがアタックしている間（BS43-RV026-2）。ownFieldOnlySelfAndNamed＝自分のスピリット/アルティメットが、発生源自身とカード名に nameContains を含むちょうど1体だけの間（発生源が名前に合っても数は変えない。PB16-D04-2）。ownSpiritNameCountAtLeast＝カード名に nameContains を含む自分のスピリットが count 体以上いる間（F29・BS40-074-2）。ownBurstSet＝自分のバーストがセットされている間だけ（BS28-043-3）。selfHasSoulCore＝発生源自身に[ソウルコア]が置かれている間だけ（entryActive が判定）。soulCoreIn も entryActive（#1553）。ownSymbolColorsAtLeast＝自分のフィールドのシンボル色数がこれ以上（1シンボル1色・究極シンボル除外。BS35-XX02-3）。grandwalkers＝条件に合う創界神ネクサスがある間だけ（BS52-012・021）。count＝AuraCondition の count 軸と同形（F52A-1・BS52-037）
          summonedPick?: CardPick // 召喚するカードの絞り込み（BS30-068-1。summonReductionOnly と併用し、pick に合うカードを召喚するときだけ固定する。刻印に pick を持たせ、軽減計算が召喚中のカードを引数で渡して照合する。pick が無い既存 entry は従来どおりスピリットカードの召喚でのみ読む）
          phaseTurn?: { phase?: Phase; turn: "own" | "opponent" | "both" } // phase 省略＝そのターンの間ずっと（BS35-XX02-3）
      } & (
          | {
                summonReductionOnly: true // 召喚／【チェンジ】の軽減計算の間だけ。ライフダメージ等の他のシンボル参照には効かない（2026-09-02確認・FCB06-5）
                on: ("summon" | "change")[] // どのタイミングの軽減計算に効くか（必須。FCB06-5）
            }
          | {
                summonReductionOnly?: never
                on?: never
            }
      ) & (
          | {
                symbols: [Color | "ultimate", ...(Color | "ultimate")[]] // 複数色・究極シンボル配列への固定（BS35-XX02-3 の6色1つずつ、G45-17・BS45-066 の青1＋究極1等）
                count?: never
                color?: never
                copyFromSource?: never
                designatedColorOnSummon?: never
            }
          | {
                copyFromSource: true // 発生源自身の現在のシンボル構成をそのまま写す（BS34-039-3）
                symbols?: never
                count?: never
                color?: never
                designatedColorOnSummon?: never
            }
          | {
                designatedColorOnSummon: true // 「〜を召喚するとき、色1色を指定し、このネクサスのシンボルを指定した色のシンボル count 個にする」（BSC29-014）。指定色は軽減計算が召喚中のカードを引数で受け取り、その軽減に最も効く色として決める（読み側 shared/rules/symbols.ts）
                count: number
                summonReductionOnly: true
                summonedPick: CardPick
                symbols?: never
                color?: never
                copyFromSource?: never
            }
          | {
                count: number
                color?: Color
                symbols?: never
                copyFromSource?: never
                designatedColorOnSummon?: never
            }
      ))
    | {
          id: string
          kind: "nexusSymbolControl" // 発生源が場にありレベル有効の間、お互いの創界神ネクサス以外のネクサスすべてのシンボルを color として扱い、さらに発生源の持ち主のシンボルとして扱う（G45-18・BS45-085 Lv1-2。Q22866〜Q22869）
          levels: number[] | null
          turn: "own" | "opponent" | "both"
          color: Color
          excludeGrandwalker: true
      }
    | {
          id: string
          kind: "nexusSymbolControl" // WSB-11（BS49-084【神域】Q20691〜Q20694）：相手の創界神ネクサスすべてのシンボルを color として扱い、この効果以外でシンボルの色は変更されず、お互いのシンボルとして扱う
          levels: number[] | null
          whileCombined: WhileCombined
          target: "opponentGrandwalkers"
          color: Color
          lockColor: true
          mutual: true
      }
    | {
          id: string
          kind: "nexusSymbolControl" // F5558-1（SD55-003 Q17223・Q17224・Q28715）：お互いの創界神ネクサスすべてのシンボルを神シンボルとして扱い、この効果以外でシンボルの色は変更されない
          levels: number[] | null
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }
          target: "allGrandwalkers"
          symbol: "god"
          lockColor: true
      }
    | {
          id: string
          kind: "tegamotoSymbolAsField" // 自分の手元（from 指定時はそのゾーン）にあるこのカードのシンボルを、フィールドにあるものとしても扱う（BS37-060・061。Q6046・Q6047・Q6049・Q6050）
          alsoColors?: Color[] // このカードのシンボルを他の色としても扱う（BS43-062。Q6991・Q6992）
          summonedPick?: CardPick // 指定時は、この条件に合うカードを召喚するときだけ軽減・フィールドシンボルとして扱う（FCB07-10・CB07-049 Q13523）
          from?: "tegamoto" | "trash" // どこにあるときに数えるか（省略時は "tegamoto"）
          forKeyword?: Keyword // 指定時は、そのキーワードの使用時（例: 【武力介入】"buryokuKainyu"）だけ数える（F5054-14・SD53-005/006/007/X02）
      }
    | {
          id: string
          kind: "summonTegamotoSymbolAsField" // G46-21（BS46-X04）：このカードを召喚するとき、自分の手元にある指定系統のカードのシンボルをフィールドにあるものとして扱う（Q27216：自身の手元召喚でも軽減可／Q27217：手元のカードを使えない効果中は軽減不可）
          levels: null
          family: string | string[]
      }
    | {
          id: string
          kind: "stealOpponentSymbols" // F54A-9（BS54-051 Q8530・Q8531）：相手の条件一致スピリットすべてのシンボルを自分のシンボルとして扱う（相手は使えず自分が軽減・参照に使える）
          levels: number[] | null
          phaseTurn: { phase?: Phase; turn: "own" | "opponent" | "both" }
          filter: ResolvedTargetFilter
      }
