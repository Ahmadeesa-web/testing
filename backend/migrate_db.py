import sqlite3

def migrate():
    try:
        conn = sqlite3.connect('chem_erp.db')
        conn.execute("ALTER TABLE users ADD COLUMN permissions JSON DEFAULT '[]'")
        conn.commit()
        print("Successfully added permissions column!")
    except Exception as e:
        print("Migration bypassed or error:", e)
    finally:
        conn.close()

if __name__ == '__main__':
    migrate()
