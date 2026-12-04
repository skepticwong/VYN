"""Fill an empty database with sample content so the site can be tried out.

    python -m backend.seed

Everything it creates is marked "Sample" so it is easy to spot and delete.
"""
from datetime import timedelta

from . import clock
from .app import app  # noqa: F401  (registers every table)
from .content import models as c
from .database import Base, SessionLocal, engine
from .ticketing import models as t
from .ticketing import schemas as ts
from .ticketing.service import replace_floor_plan


def seats(rows, section, per_row, start_y, start_x=220, gap=32, row_gap=34, aisle_after=7):
    out = []
    for ri, row in enumerate(rows):
        for i in range(per_row):
            out.append({"row": row, "number": i + 1, "section": section,
                        "x": start_x + i * gap + (30 if i >= aisle_after else 0), "y": start_y + ri * row_gap})
    return out


def main():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    if db.query(t.Event).count() or db.query(c.Product).count():
        print("Database already has content; nothing seeded.")
        return
    now = clock.now()
    designer = c.Collaborator(name="Sample Designer", discipline="fashion", bio="Sample bio. Replace with the designer's story.")
    painter = c.Collaborator(name="Sample Painter", discipline="art", bio="Sample bio. Replace with the painter's story.")
    musician = c.Collaborator(name="Sample Musician", discipline="music", bio="Sample bio. Replace with the musician's story.")
    poet = c.Collaborator(name="Sample Poet", discipline="writing", bio="Sample bio.")
    db.add_all([designer, painter, musician, poet])
    drop = c.Drop(name="Sample drop", story="Sample story for the first drop.", release_at=now - timedelta(days=1), collaborator=designer)
    nxt = c.Drop(name="Next sample drop", story="Coming soon.", release_at=now + timedelta(days=5), collaborator=painter)
    db.add_all([drop, nxt])
    db.add_all([
        c.Product(title="Sample jacket", category="fashion", price=95000, stock=6, edition_size=10, sizes=["S", "M", "L", "XL"],
                  description="Sample description.", drop=drop, collaborator=designer),
        c.Product(title="Sample dress", category="fashion", price=120000, stock=3, edition_size=5, sizes=["S", "M", "L"], drop=drop, collaborator=designer),
        c.Product(title="Sample painting", category="art", price=450000, stock=1, edition_size=1, details="Acrylic on canvas, 90 x 120 cm",
                  drop=drop, collaborator=painter),
        c.Product(title="Sample album", category="music", price=15000, stock=500, details="Digital download", collaborator=musician),
        c.Product(title="Sample hidden piece", category="art", price=300000, stock=1, drop=nxt, collaborator=painter),
    ])
    db.add_all([
        c.Post(kind="poem", title="Sample poem", author="Sample Poet", excerpt="A sample poem.",
               body="First sample line\nSecond sample line\nThird sample line\nFourth sample line\n\nA new stanza\nAnd its last line",
               publish_at=now - timedelta(days=2)),
        c.Post(kind="article", title="Sample article", author="VYN", excerpt="A sample article.",
               body="Sample paragraph one.\n\nSample paragraph two.", publish_at=now - timedelta(days=3)),
    ])
    live = t.Event(title="Sample live show", venue_name="Sample venue, Lilongwe", starts_at=now + timedelta(days=14),
                   lineup="Sample Musician", description="Sample description of the show.", premiere_at=now - timedelta(hours=1),
                   takedown_at=now + timedelta(days=3), shapes=[])
    soon = t.Event(title="Sample next premiere", venue_name="Sample venue", starts_at=now + timedelta(days=30),
                   teaser="Something drops this weekend", premiere_at=now + timedelta(days=2), shapes=[])
    private = t.Event(title="Sample private dinner", venue_name="Sample gallery", starts_at=now + timedelta(days=10), kind="exclusive",
                      access="invite", invite_code="sample-invite", premiere_at=now - timedelta(hours=1), shapes=[])
    db.add_all([live, soon, private])
    db.commit()
    plan = ts.FloorPlanIn(width=1000, height=520,
                          shapes=[{"kind": "stage", "x": 300, "y": 20, "w": 400, "h": 60, "label": "STAGE"},
                                  {"kind": "bar", "x": 40, "y": 440, "w": 160, "h": 50, "label": "BAR"}],
                          sections=[{"key": "vip", "name": "VIP", "color": "#E5765C", "price": 150000},
                                    {"key": "gold", "name": "Gold", "color": "#8CBEBF", "price": 80000},
                                    {"key": "gen", "name": "General", "color": "#DFE0C3", "price": 35000}],
                          seats=seats("AB", "vip", 14, 140) + seats("CD", "gold", 14, 230) + seats("EFG", "gen", 14, 320))
    for ev in (live, private):
        replace_floor_plan(db, ev, plan)
    print("Seeded sample content. Invite-only sample event code: sample-invite")


if __name__ == "__main__":
    main()
