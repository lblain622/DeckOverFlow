import { PrismaClient, Prisma } from "../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import "dotenv/config";

const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({
    adapter,
});

// Download helper
async function downloadJson<T>(url: string): Promise<T> {
    console.log(`Downloading from ${url}`)
    const res = await fetch(url)
    return res.json()
}

function chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = []
    for (let i = 0; i < array.length; i += size) {
        chunks.push(array.slice(i, i + size))
    }
    return chunks
}

async function syncCards(cards: any[]) {
    console.log("Syncing OracleCards and Card printings...")

    const oracleMap = new Map<string, any>()
    const printingCards: any[] = []

    for (const card of cards) {
        // Handle reversible cards (cards with card_faces)
        if (card.layout === 'reversible_card' && card.card_faces) {
            // For reversible cards, each face becomes a separate printing
            for (const face of card.card_faces) {
                if (face.oracle_id) {
                    // Add to oracle map if not exists
                    if (!oracleMap.has(face.oracle_id)) {
                        oracleMap.set(face.oracle_id, {
                            oracleId: face.oracle_id,
                            name: face.name,
                            oracleText: face.oracle_text,
                            typeLine: face.type_line,
                            cmc: card.cmc, // CMC is usually at card level
                            colors: face.colors ?? [],
                            colorIdentity: card.color_identity ?? [],
                            keywords: card.keywords ?? [],
                            legalities: card.legalities ?? {}
                        })
                    }

                    // Create a printing for this face
                    printingCards.push({
                        id: `${card.id}_${face.name}`, // Create unique ID for each face
                        oracle_id: face.oracle_id,
                        set: card.set,
                        set_name: card.set_name,
                        collector_number: card.collector_number,
                        rarity: card.rarity,
                        released_at: card.released_at,
                        mana_cost: face.mana_cost,
                        image_uris: face.image_uris ?? card.image_uris,
                        artist: face.artist ?? card.artist,
                        border_color: card.border_color,
                        frame: card.frame,
                        full_art: card.full_art,
                        textless: card.textless,
                        type_line: face.type_line
                    })
                }
            }
        }
        // Handle normal cards with oracle_id at root
        else if (card.oracle_id) {
            // Add to oracle map
            if (!oracleMap.has(card.oracle_id)) {
                oracleMap.set(card.oracle_id, {
                    oracleId: card.oracle_id,
                    name: card.name,
                    oracleText: card.oracle_text,
                    typeLine: card.type_line,
                    cmc: card.cmc,
                    colors: card.colors ?? [],
                    colorIdentity: card.color_identity ?? [],
                    keywords: card.keywords ?? [],
                    legalities: card.legalities ?? {}
                })
            }

            // Add printing
            printingCards.push({
                id: card.id,
                oracle_id: card.oracle_id,
                set: card.set,
                set_name: card.set_name,
                collector_number: card.collector_number,
                rarity: card.rarity,
                released_at: card.released_at,
                mana_cost: card.mana_cost,
                image_uris: card.image_uris,
                artist: card.artist,
                border_color: card.border_color,
                frame: card.frame,
                full_art: card.full_art,
                textless: card.textless,
                type_line: card.type_line
            })
        }
        // Handle other edge cases (like cards with faces but not reversible)
        else if (card.card_faces) {
            // For other multi-faced cards, oracle_id might be on faces
            for (const face of card.card_faces) {
                if (face.oracle_id) {
                    if (!oracleMap.has(face.oracle_id)) {
                        oracleMap.set(face.oracle_id, {
                            oracleId: face.oracle_id,
                            name: face.name,
                            oracleText: face.oracle_text,
                            typeLine: face.type_line,
                            cmc: card.cmc,
                            colors: face.colors ?? [],
                            colorIdentity: card.color_identity ?? [],
                            keywords: card.keywords ?? [],
                            legalities: card.legalities ?? {}
                        })
                    }

                    printingCards.push({
                        id: `${card.id}_${face.name}`,
                        oracle_id: face.oracle_id,
                        set: card.set,
                        set_name: card.set_name,
                        collector_number: card.collector_number,
                        rarity: card.rarity,
                        released_at: card.released_at,
                        mana_cost: face.mana_cost,
                        image_uris: face.image_uris ?? card.image_uris,
                        artist: face.artist ?? card.artist,
                        border_color: card.border_color,
                        frame: card.frame,
                        full_art: card.full_art,
                        textless: card.textless,
                        type_line: face.type_line
                    })
                }
            }
        }
    }

    const oracleCards = Array.from(oracleMap.values())
    console.log(`Found ${oracleCards.length} unique Oracle cards from ${cards.length} total cards`)
    console.log(`Created ${printingCards.length} card printings`)

    // Sync Oracle cards
    const oracleChunks = chunkArray(oracleCards, 100)
    let oracleCreated = 0

    for (const chunk of oracleChunks) {
        try {
            const result = await prisma.oracleCard.createMany({
                data: chunk,
                skipDuplicates: true
            })
            oracleCreated += result.count
            console.log(`Created ${result.count} Oracle cards in chunk`)
        } catch (error) {
            console.log('CreateMany failed, falling back to individual inserts')
            for (const o of chunk) {
                try {
                    await prisma.oracleCard.upsert({
                        where: { oracleId: o.oracleId },
                        update: o,
                        create: o
                    })
                    oracleCreated++
                } catch (e) {
                    if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) {
                        console.error(`Failed to create oracle card ${o.oracleId}:`, e)
                    }
                }
            }
        }
    }

    console.log(`OracleCards synced. Total created: ${oracleCreated}`)

    // Sync card printings
    const printingChunks = chunkArray(printingCards, 100)
    let printingCreated = 0

    for (const chunk of printingChunks) {
        for (const card of chunk) {
            try {
                await prisma.card.upsert({
                    where: {
                        id: card.id
                    },
                    update: {
                        oracleId: card.oracle_id,
                        setCode: card.set,
                        setName: card.set_name,
                        collectorNumber: card.collector_number,
                        rarity: card.rarity,
                        releasedAt: card.released_at ? new Date(card.released_at) : null,
                        manaCost: card.mana_cost,
                        imageSmall: card.image_uris?.small,
                        imageNormal: card.image_uris?.normal,
                        imageLarge: card.image_uris?.large,
                        artist: card.artist,
                        borderColor: card.border_color,
                        frame: card.frame,
                        fullArt: card.full_art,
                        textless: card.textless
                    },
                    create: {
                        id: card.id,
                        oracleId: card.oracle_id,
                        setCode: card.set,
                        setName: card.set_name,
                        collectorNumber: card.collector_number,
                        rarity: card.rarity,
                        releasedAt: card.released_at ? new Date(card.released_at) : null,
                        manaCost: card.mana_cost,
                        imageSmall: card.image_uris?.small,
                        imageNormal: card.image_uris?.normal,
                        imageLarge: card.image_uris?.large,
                        artist: card.artist,
                        borderColor: card.border_color,
                        frame: card.frame,
                        fullArt: card.full_art,
                        textless: card.textless
                    }
                })
                printingCreated++
            } catch (error) {
                console.error(`Failed to sync card ${card.id}:`, error)
            }
        }
        console.log(`Processed chunk: ${printingCreated} total card printings synced`)
    }

    console.log(`Card printings synced. Total: ${printingCreated}`)
}

async function syncRulings(rulings: any[]) {
    console.log("Syncing rulings...")

    // Filter out rulings without oracle_id
    const validRulings = rulings.filter(r => r.oracle_id != null)
    console.log(`Total rulings: ${rulings.length}, Valid rulings: ${validRulings.length}`)

    const rulingChunks = chunkArray(validRulings, 500)
    let rulingCreated = 0

    for (const chunk of rulingChunks) {
        try {
            const result = await prisma.ruling.createMany({
                data: chunk.map(r => ({
                    oracleId: r.oracle_id,
                    source: r.source,
                    publishedAt: new Date(r.published_at),
                    comment: r.comment
                })),
                skipDuplicates: true
            })
            rulingCreated += result.count
            console.log(`Created ${result.count} rulings in chunk`)
        } catch (error) {
            console.log('CreateMany failed, falling back to individual inserts')
            for (const r of chunk) {
                try {
                    await prisma.ruling.create({
                        data: {
                            oracleId: r.oracle_id,
                            source: r.source,
                            publishedAt: new Date(r.published_at),
                            comment: r.comment
                        }
                    })
                    rulingCreated++
                } catch (e) {
                    if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) {
                        console.error('Error creating ruling:', e)
                    }
                }
            }
        }
    }

    console.log(`Rulings synced. Total: ${rulingCreated}`)
}

async function handleSeed() {
    try {
        console.log('Fetching bulk data metadata...')
        const cardsRes = await fetch("https://api.scryfall.com/bulk-data/default_cards")
        const rulesRes = await fetch("https://api.scryfall.com/bulk-data/rulings")

        if (!cardsRes.ok || !rulesRes.ok) {
            throw new Error('Failed to fetch bulk data metadata')
        }

        const cardsMeta = await cardsRes.json()
        const rulesMeta = await rulesRes.json()

        console.log('Downloading card data...')
        const cardData = await downloadJson<any[]>(cardsMeta.download_uri)
        console.log(`Downloaded ${cardData.length} cards`)

        console.log('Downloading ruling data...')
        const ruleData = await downloadJson<any[]>(rulesMeta.download_uri)
        console.log(`Downloaded ${ruleData.length} rulings`)

        console.log('Clearing existing data...')
        await prisma.$transaction([
            prisma.ruling.deleteMany({}),
            prisma.card.deleteMany({}),
            prisma.oracleCard.deleteMany({})
        ])

        await syncCards(cardData)
        await syncRulings(ruleData)

        // Verify counts
        const oracleCount = await prisma.oracleCard.count()
        const cardCount = await prisma.card.count()
        const rulingCount = await prisma.ruling.count()

        console.log('Seed completed successfully!')
        console.log(`Final counts - OracleCards: ${oracleCount}, Cards: ${cardCount}, Rulings: ${rulingCount}`)

    } catch (error) {
        console.error('Error during seed:', error)
        throw error
    } finally {
        await prisma.$disconnect()
    }
}

export async function main() {
    await handleSeed()
}


    main()
        .catch((e) => {
            console.error(e)
            process.exit(1)
        })
