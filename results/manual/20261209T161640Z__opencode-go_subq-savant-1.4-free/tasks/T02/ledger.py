"""Invoice ledger with idempotent, validated event application.

Public interface (unchanged from the starter):
    Ledger()
    apply(event) -> int   # new balance for the event's invoice
    balance(invoice_id) -> int
"""

_KINDS = ("charge", "refund")


class Ledger:
    def __init__(self):
        self.balances = {}
        # event_id -> canonical contents of the one event processed under that ID
        self.seen = {}

    def balance(self, invoice_id):
        return self.balances.get(invoice_id, 0)

    @staticmethod
    def _validate(event):
        if not isinstance(event, dict):
            raise ValueError("event must be a dict")
        event_id = event.get("event_id")
        invoice_id = event.get("invoice_id")
        kind = event.get("kind")
        cents = event.get("cents")
        if not isinstance(event_id, str) or not event_id:
            raise ValueError("event_id must be a nonempty string")
        if not isinstance(invoice_id, str) or not invoice_id:
            raise ValueError("invoice_id must be a nonempty string")
        if kind not in _KINDS:
            raise ValueError('kind must be "charge" or "refund"')
        # bool is a subclass of int; the contract explicitly excludes it.
        if type(cents) is not int or cents <= 0:
            raise ValueError("cents must be a positive integer")
        return event_id, invoice_id, kind, cents

    def apply(self, event):
        event_id, invoice_id, kind, cents = self._validate(event)
        contents = (invoice_id, kind, cents)
        if event_id in self.seen:
            if self.seen[event_id] != contents:
                raise ValueError(
                    f"event_id {event_id!r} was already used with different contents"
                )
            return self.balance(invoice_id)
        current = self.balance(invoice_id)
        if kind == "refund" and cents > current:
            raise ValueError("refund exceeds the invoice's unrefunded balance")
        new_balance = current + cents if kind == "charge" else current - cents
        # Commit only after every check passed, so rejections change nothing.
        self.balances[invoice_id] = new_balance
        self.seen[event_id] = contents
        return new_balance
