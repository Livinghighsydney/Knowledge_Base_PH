from tortoise import BaseDBAsyncClient

RUN_IN_TRANSACTION = True


async def upgrade(db: BaseDBAsyncClient) -> str:
    return """
        CREATE TABLE IF NOT EXISTS "refresh_tokens" (
    "id" SERIAL NOT NULL PRIMARY KEY,
    "jti" VARCHAR(64) NOT NULL UNIQUE,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked" BOOL NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL,
    "user_id" INT NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "idx_refresh_tok_jti_292326" ON "refresh_tokens" ("jti");"""


async def downgrade(db: BaseDBAsyncClient) -> str:
    return """
        DROP TABLE IF EXISTS "refresh_tokens";"""


MODELS_STATE = (
    "eJztmm1v4jgQx79KlFc9qbcqHO2ueBcoaLnl4QTp7WrvTpZJBvCR2NR22qJev/vJSSAPBE"
    "ooVEDzrh17bOc3tpn/JM+6y2xwxKc7AVyvas86xS7oVS1hv9R0PJtFVmWQeOj4HT0B3Lfg"
    "oZAcW1KvaiPsCLjUdBuExclMEkb1qkY9x1FGZgnJCR1HJo+Sew+QZGOQE38hf/1zqemE2v"
    "AEYvHvbIpGBBw7sU5iq7l9O5LzmW9rUdn0O6rZhshijufSqPNsLieMLnsTKpV1DBQ4lqCG"
    "l9xTy1erCx9z8UTBSqMuwRJjPjaMsOfI2OMOUWTTEer2TDRomAjpOQBZjCq4hEpF41kfqy"
    "X8Wi5VPle+/HZT+XKp6f4yl5bPL8HUEZjA0cfTNfUXvx1LHPTwGUdQwcXEWeVan2CeDXbp"
    "kGIrJE+zXZA8XrgufkIO0LGcKKLX1xtQ/mn061+N/kX5+voXNSXj2AqORTdsKgdtinfEd4"
    "LFBGw0w0I8Mm7nIZ3huhPzkOgS+aJLxDw6xOcBnTMHskk3qOf6tFtUSEwtWKG+8N3P9t6G"
    "tS4kHo30fLh147bT6lY1bLuE/k0HptFsVrVopJxhKN1sEYXSzdogqKZkDIhA2JLkISMQNc"
    "YcwHTNxR33SwVhyJhzqCgsLQfY8hvY1nq9thrZFeLe8Q0tMwX5rlNr9C9KPntx7xAJ8as9"
    "Rpw+EKl+WqdA89wzab8DXTJndrGH1OBpRjgIhOUq8lssQRIXNmJPDpBib4cjfFr8cXrX/Q"
    "byZqvTGJhG54/EAbg1zIZqKfvWecp6kb6DloNo31vmV039q/3sdRs+TSbkmPszRv3Mn7pa"
    "E/YkQ5Q9ImzHmSzMC1Mi5hYHxX2HYCc99xDlne64Q544DtjuUWce7sATCXt4WDZG3ZvZO0"
    "Y96VlE/YgPe7j69P1uo+Ec5ROeab/XNejxX+L7UKFK14+mmSI0YrYKusk4kDH9BvOVvD1F"
    "NlXHOC3CIb7IGi2R48dlNWR1ezGKbHAgSAoHDVPr3rXbuk97iK3pI+Y22ogdREaGHno2v/"
    "XBwf6zfBDeSR0JIw5iEqTGb8TUD8YyF1n2id30W/HCnk0kctj4jawMNU6bjc9oW6nzyMos"
    "dg4TJ3S1yS27aQumeOw/kppbzZS1tTIqu+mtt77Cu7rhi1Lv2ZR6/5UkT1kg7H52Zd6byh"
    "bFgJvK2lqAakqWAnavAexd/B/pz8YJCoJVHcjhgU3BzlnPjHkV1cwc1cyi1vIhay0CeD69"
    "HfPYSWkfXXAPK7UVrvcT2ccGd1uVHdtUCX1dNwZ147axSV4fMtFf6qKMJD+umdYn+EmFVi"
    "T3Z5Pcq3emgaTeNr+PPN7vVfcpJ/lUEjkPIOX5XCbpVqDeHnXWPfEqaHKm38nsn/IQRoxn"
    "7OXfB71uNuLII51UE0tq/2kOESf4bmMDV4UikTgveF50jB9p1PV2r5bOiNUAtRR3PJJZKd"
    "h67EuHgvru1As5+RHlJLYky6kn4y7Fq9tX9aSPq3hr+4qejG+q3C9sD6oogRNrkqkng5bN"
    "ajLqUyjJc1GSD8BFTikZczlDgXOQz0fVocoj1oPuZ0i3dHW1zafnV1frvz1Xbalsj1EJwd"
    "HeNsuOubwpzz422i/vkGiv5Afv+WP28j/RFZNg"
)
