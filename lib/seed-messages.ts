import { SUPABASE_KEY, SUPABASE_URL } from "./config"

export type SeedMessage = { id: string; text: string }

/** Shown while there are only a few messages from visitors, or none can be loaded. */
const SAMPLES: SeedMessage[] = [
  "I hope HCI cares not only about efficiency, but also about people's feelings, dignity and choices when they use technology.",
  "Maybe anonymity isn't a privacy switch but a safe distance you can slowly adjust: closer when you want to be heard, further when you want to be alone.",
  "This experience made me realize an interface doesn't have to hand you the answer. Sometimes a little wind and waiting for a seed make people more willing to share their own thoughts.",
  "I hope future HCI research walks into real everyday life more often, instead of only looking for the fastest interaction in a lab.",
  "If everyone could plant their picture of HCI in one sentence, the map of this field might become richer than any index of papers.",
  "I used to think good interaction meant one step less. Now I think it should also make clearer to people what they are doing.",
  "I hope HCI puts the experiences of marginalized communities at the center, not in a usability test remembered at the last minute.",
  "Separate being anonymous from leaving a trace: let me keep what I expressed without having to hand over who I am.",
  "When you read a seed in the headset, your hand slows down by itself. That slowness gave me the patience to finish a whole paragraph.",
  "I hope HCI education teaches us not only tools, but also how to observe a person really using one.",
  "Could we turn “seeing a paper” into “entering the space of an idea”, and then carry it with us when we leave?",
  "The best AI may not be the one that gives the most suggestions. It listens first, then decides whether to speak.",
  "I hope HCI takes seriously what hasn't been measured: hesitation, awkwardness, trust, and the moment of being understood.",
  "If technology makes us more efficient but more afraid to stop, maybe we should design rest as an interaction.",
  "Only after planting my hope did I notice it isn't just a wish. It's also a small thing I'm willing to do next.",
  "I hope the conversation in HCI includes more people from different disciplines and places, instead of a few defining the future.",
  "Maybe we should keep a space for ideas that aren't finished yet, so they can be heard first and slowly grow into questions.",
  "A tiny piece of feedback, a seed turning warm yellow, is enough to be sure: the system is really listening.",
].map((text, i) => ({ id: `sample-${i}`, text }))

/** The newest visible messages that visitors left in VR. */
export async function fetchMessages(signal?: AbortSignal): Promise<SeedMessage[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/seed_messages?select=id,words&order=created_at.desc&limit=500`, {
    headers: { apikey: SUPABASE_KEY },
    cache: "no-store",
    signal,
  })
  if (!res.ok) throw new Error(`messages: HTTP ${res.status}`)
  const rows: { id: string; words: string }[] = await res.json()
  return rows.map((row) => ({ id: row.id, text: row.words }))
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Draws messages without repetition; reshuffles once every message has been shown. */
export function createMessageDeck() {
  let visitors: SeedMessage[] | null = null
  let arrived: SeedMessage[] = [] // came in while the page was open: shown first
  let pool: SeedMessage[] = []
  let last: SeedMessage | null = null

  // Samples only fill up the tree until there are enough real messages.
  const all = () => [...(visitors ?? []), ...SAMPLES.slice(0, Math.max(0, SAMPLES.length - (visitors?.length ?? 0)))]

  return {
    /** The current list from the database, newest first. Messages that are gone from it are no longer shown. */
    update(messages: SeedMessage[]) {
      if (visitors === null) {
        visitors = messages
        pool = []
        return
      }
      const known = new Set(visitors.map((m) => m.id))
      const added = messages.filter((m) => !known.has(m.id))
      visitors = messages
      const valid = new Set(all().map((m) => m.id))
      arrived = [...added, ...arrived].filter((m) => valid.has(m.id))
      pool = pool.filter((m) => valid.has(m.id))
    },
    next(): SeedMessage {
      if (arrived.length > 0) return (last = arrived.shift()!)
      if (pool.length === 0) {
        pool = shuffle(all())
        if (last && pool.length > 1 && pool[0].id === last.id) pool.push(pool.shift()!)
      }
      last = pool.shift()!
      return last
    },
  }
}
