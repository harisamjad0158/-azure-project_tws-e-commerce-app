import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

const BASE = "http://127.0.0.1:3000";

async function request(
    path,
    {
        method = "GET",
        body,
        cookie,
        key
    } = {}
) {
    const headers = {
        Accept: "application/json"
    };

    if (body !== undefined) {
        headers["Content-Type"] = "application/json";
    }

    if (cookie) {
        headers.Cookie = cookie;
    }

    if (key) {
        headers["Idempotency-Key"] = key;
    }

    const response = await fetch(BASE + path, {
        method,
        headers,
        body: body === undefined
            ? undefined
            : JSON.stringify(body),
        redirect: "manual",
        signal: AbortSignal.timeout(30000)
    });

    const text = await response.text();

    let data;

    try {
        data = JSON.parse(text);
    } catch {
        data = null;
    }

    return {
        status: response.status,
        headers: response.headers,
        data
    };
}

function expectStatus(response, expected) {
    assert.equal(
        response.status,
        expected,
        `Expected HTTP ${expected}; received HTTP ${response.status}`
    );
}

async function registerCustomer() {
    const email = `commerce-${randomUUID()}@example.test`;
    const password = `Test-${randomUUID()}-A1!`;

    const response = await request(
        "/api/auth/register",
        {
            method: "POST",
            body: {
                name: "Commerce Integration Customer",
                email,
                password
            }
        }
    );

    expectStatus(response, 201);

    const cookie = response.headers.getSetCookie()
        .find(value => /;\s*HttpOnly/i.test(value));

    assert.ok(cookie, "Session cookie missing");

    return {
        cookie: cookie.split(";")[0],
        id: response.data.user.id
    };
}

async function getProduct(id) {
    const response = await request(
        `/api/products/${encodeURIComponent(id)}`
    );

    expectStatus(response, 200);

    const product = response.data.product ?? response.data;

    assert.equal(product.originalId, id);
    assert.ok(Number.isInteger(product.amount));
    assert.ok(Number.isFinite(product.price));

    return product;
}

function checkoutBody(items) {
    const address = {
        title: "Integration Test Customer",
        streetAddress: "Test Street 1",
        city: "Bremen",
        zip: "28195",
        country: "Germany"
    };

    return {
        shippingAddress: address,
        billingAddress: address,
        paymentMethod: "cash on delivery",
        items,
        total: 0.01
    };
}

function getOrder(response) {
    const order = response.data.order ?? response.data;

    assert.ok(order._id, "Order identifier missing");

    return order;
}

test("EasyShop commerce integration", async t => {
    const customer = await registerCustomer();
    const outsider = await registerCustomer();

    const cookie = customer.cookie;

    const firstId = "demo-bags-001";
    const secondId = "demo-gadgets-001";

    const first = await getProduct(firstId);
    const second = await getProduct(secondId);

    assert.ok(first.amount >= 3);
    assert.ok(second.amount >= 1);
    assert.ok(second.amount < 100);

    let createdOrderId;

    const key = randomUUID();

    const body = checkoutBody([
        {
            productId: firstId,
            quantity: 2,
            price: 0.01
        }
    ]);

    async function cancelOrder(id) {
        return request(`/api/orders/${id}`, {
            method: "DELETE",
            cookie
        });
    }

    try {
        await t.test(
            "IT-19: Add product to shopping cart",
            async () => {
                const r = await request("/api/cart", {
                    method: "POST",
                    cookie,
                    body: {
                        productId: firstId,
                        quantity: 1,
                        price: 0.01
                    }
                });

                assert.ok(
                    [200, 201].includes(r.status),
                    `Unexpected HTTP ${r.status}`
                );
            }
        );

        await t.test(
            "IT-20: Cart uses authoritative price",
            async () => {
                const r = await request("/api/cart", {
                    cookie
                });

                expectStatus(r, 200);

                const cart = r.data.cart ?? r.data;
                const items = cart.items;

                assert.ok(Array.isArray(items));

                const item = items.find(item =>
                    item.productId === firstId ||
                    item.product === firstId ||
                    item.product?.originalId === firstId
                );

                assert.ok(item, "Cart item missing");
                assert.equal(item.quantity, 1);
                assert.equal(item.price, first.price);
            }
        );

        await t.test(
            "IT-21: Update cart quantity",
            async () => {
                const r = await request("/api/cart", {
                    method: "POST",
                    cookie,
                    body: {
                        productId: firstId,
                        quantity: 2
                    }
                });

                assert.ok([200, 201].includes(r.status));

                const result = await request("/api/cart", {
                    cookie
                });

                expectStatus(result, 200);

                const cart = result.data.cart ?? result.data;

                assert.equal(cart.items.length, 1);
                assert.equal(cart.items[0].quantity, 2);
            }
        );

        await t.test(
            "IT-22: Reject invalid cart quantity",
            async () => {
                const r = await request("/api/cart", {
                    method: "POST",
                    cookie,
                    body: {
                        productId: firstId,
                        quantity: 0
                    }
                });

                expectStatus(r, 400);
            }
        );

        await t.test(
            "IT-23: Reject insufficient cart inventory",
            async () => {
                assert.ok(first.amount < 100);

                const r = await request("/api/cart", {
                    method: "POST",
                    cookie,
                    body: {
                        productId: firstId,
                        quantity: first.amount + 1
                    }
                });

                expectStatus(r, 409);
            }
        );

        await t.test(
            "IT-24: Reject missing checkout idempotency key",
            async () => {
                const r = await request("/api/orders", {
                    method: "POST",
                    cookie,
                    body
                });

                expectStatus(r, 400);
            }
        );

        await t.test(
            "IT-25: Reject invalid idempotency key",
            async () => {
                const r = await request("/api/orders", {
                    method: "POST",
                    cookie,
                    key: "invalid-key",
                    body
                });

                expectStatus(r, 400);
            }
        );

        await t.test(
            "IT-26: Successful transactional checkout",
            async () => {
                const r = await request("/api/orders", {
                    method: "POST",
                    cookie,
                    key,
                    body
                });

                expectStatus(r, 201);

                const order = getOrder(r);
                createdOrderId = order._id;

                assert.equal(order.status, "pending");
                assert.equal(order.items.length, 1);
                assert.equal(order.items[0].quantity, 2);
                assert.equal(order.items[0].price, first.price);
            }
        );

        await t.test(
            "IT-27: Inventory deducted exactly once",
            async () => {
                assert.ok(createdOrderId);

                const product = await getProduct(firstId);

                assert.equal(
                    product.amount,
                    first.amount - 2
                );
            }
        );

        await t.test(
            "IT-28: Duplicate checkout returns same order",
            async () => {
                assert.ok(createdOrderId);

                const r = await request("/api/orders", {
                    method: "POST",
                    cookie,
                    key,
                    body
                });

                expectStatus(r, 200);

                assert.equal(
                    getOrder(r)._id,
                    createdOrderId
                );

                const product = await getProduct(firstId);

                assert.equal(
                    product.amount,
                    first.amount - 2
                );
            }
        );

        await t.test(
            "IT-29: Reject conflicting idempotency request",
            async () => {
                assert.ok(createdOrderId);

                const changed = checkoutBody([
                    {
                        productId: firstId,
                        quantity: 3
                    }
                ]);

                const r = await request("/api/orders", {
                    method: "POST",
                    cookie,
                    key,
                    body: changed
                });

                expectStatus(r, 409);

                const product = await getProduct(firstId);

                assert.equal(
                    product.amount,
                    first.amount - 2
                );
            }
        );

        await t.test(
            "IT-30: Shopping cart cleared after checkout",
            async () => {
                assert.ok(createdOrderId);

                const r = await request("/api/cart", {
                    cookie
                });

                expectStatus(r, 200);

                const cart = r.data.cart ?? r.data;

                assert.ok(Array.isArray(cart.items));
                assert.equal(cart.items.length, 0);
            }
        );

        await t.test(
            "IT-31: Cross-user order access rejected",
            async () => {
                assert.ok(createdOrderId);

                const r = await request(
                    `/api/orders/${createdOrderId}`,
                    { cookie: outsider.cookie }
                );

                assert.ok(
                    [403, 404].includes(r.status),
                    `Unexpected HTTP ${r.status}`
                );
            }
        );

        await t.test(
            "IT-32: Cross-user cancellation rejected",
            async () => {
                assert.ok(createdOrderId);

                const r = await request(
                    `/api/orders/${createdOrderId}`,
                    {
                        method: "DELETE",
                        cookie: outsider.cookie
                    }
                );

                assert.ok([403, 404].includes(r.status));
            }
        );

        await t.test(
            "IT-33: Failed checkout rolls back inventory",
            async () => {
                const beforeFirst = await getProduct(firstId);
                const beforeSecond = await getProduct(secondId);

                const r = await request("/api/orders", {
                    method: "POST",
                    cookie,
                    key: randomUUID(),
                    body: checkoutBody([
                        {
                            productId: firstId,
                            quantity: 1
                        },
                        {
                            productId: secondId,
                            quantity: beforeSecond.amount + 1
                        }
                    ])
                });

                expectStatus(r, 409);

                const afterFirst = await getProduct(firstId);
                const afterSecond = await getProduct(secondId);

                assert.equal(
                    afterFirst.amount,
                    beforeFirst.amount
                );

                assert.equal(
                    afterSecond.amount,
                    beforeSecond.amount
                );
            }
        );

        await t.test(
            "IT-34: Cancel customer order",
            async () => {
                assert.ok(createdOrderId);

                const r = await cancelOrder(createdOrderId);

                expectStatus(r, 200);

                assert.equal(
                    getOrder(r).status,
                    "cancelled"
                );
            }
        );

        await t.test(
            "IT-35: Cancellation restores inventory",
            async () => {
                const product = await getProduct(firstId);

                assert.equal(product.amount, first.amount);
            }
        );

        await t.test(
            "IT-36: Repeat cancellation cannot inflate stock",
            async () => {
                assert.ok(createdOrderId);

                const r = await cancelOrder(createdOrderId);

                assert.ok([200, 400, 409].includes(r.status));

                const product = await getProduct(firstId);

                assert.equal(product.amount, first.amount);
            }
        );

        await t.test(
            "IT-37: Cancelled order cannot be reopened",
            async () => {
                assert.ok(createdOrderId);

                const r = await request(
                    `/api/orders/${createdOrderId}`,
                    {
                        method: "PUT",
                        cookie,
                        body: { status: "processing" }
                    }
                );

                expectStatus(r, 403);

                const current = await request(
                    `/api/orders/${createdOrderId}`,
                    { cookie }
                );

                expectStatus(current, 200);

                assert.equal(
                    getOrder(current).status,
                    "cancelled"
                );
            }
        );

    } finally {
        if (createdOrderId) {
            const response = await request(
                `/api/orders/${createdOrderId}`,
                { cookie }
            );

            if (response.status === 200) {
                const order = getOrder(response);

                if (order.status === "pending") {
                    expectStatus(
                        await cancelOrder(createdOrderId),
                        200
                    );
                }
            }

            const restored = await getProduct(firstId);

            assert.equal(
                restored.amount,
                first.amount,
                "Test inventory was not restored"
            );
        }
    }
});