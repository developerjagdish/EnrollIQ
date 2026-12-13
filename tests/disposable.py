"""Create a unique local-only PostgreSQL database when explicitly requested."""

from uuid import uuid4
import atexit
import os


def database(fallback):
    if not os.getenv("IQ_TEST_PG_PORT"):
        return fallback
    import psycopg
    from psycopg import sql
    from urllib.parse import quote

    port = int(os.environ["IQ_TEST_PG_PORT"])
    password = os.environ["IQ_TEST_PG_PASSWORD"]
    name = "iqtest_" + uuid4().hex

    def execute(command):
        with psycopg.connect(
            host="127.0.0.1",
            port=port,
            user="postgres",
            password=password,
            dbname="postgres",
            autocommit=True,
        ) as connection:
            connection.execute(sql.SQL(command).format(sql.Identifier(name)))

    execute("CREATE DATABASE {}")
    atexit.register(execute, "DROP DATABASE {} WITH (FORCE)")
    return f"postgresql://postgres:{quote(password, safe='')}@127.0.0.1:{port}/{name}"
