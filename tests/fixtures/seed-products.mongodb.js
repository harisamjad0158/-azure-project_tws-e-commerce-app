try {
    const target = db.getSiblingDB("easyshop");

    if (!target.auth(credentials.user, credentials.password)) {
        throw new Error("Authentication failed");
    }

    const collection = target.getCollection("products");

    collection.createIndex(
        { originalId: 1 },
        { unique: true }
    );

    const now = new Date();

    const operations = products.map(product => ({
        updateOne: {
            filter: {
                originalId: product.originalId
            },
            update: {
                $setOnInsert: {
                    ...product,
                    createdAt: now,
                    updatedAt: now,
                    __v: 0
                }
            },
            upsert: true
        }
    }));

    const result = collection.bulkWrite(
        operations,
        { ordered: true }
    );

    const ids = products.map(p => p.originalId);

    const count = collection.countDocuments({
        originalId: { $in: ids }
    });

    if (count !== products.length) {
        throw new Error("Unexpected product count");
    }

    printjson({
        inserted: result.upsertedCount,
        existing: result.matchedCount,
        verifiedProducts: count
    });

    const categories = collection.aggregate([
        {
            $match: {
                originalId: { $in: ids }
            }
        },
        {
            $group: {
                _id: "$shop_category",
                products: { $sum: 1 },
                inventory: { $sum: "$amount" }
            }
        },
        {
            $sort: { _id: 1 }
        }
    ]).toArray();

    if (categories.length !== 8 ||
        categories.some(c => c.products !== 5)) {
        throw new Error("Category verification failed");
    }

    printjson(categories);
    print("DATABASE SEED PASSED");
    quit(0);

} catch (error) {
    print("Database seeding failed. Code: " +
        (error.code || "validation"));
    quit(1);
}