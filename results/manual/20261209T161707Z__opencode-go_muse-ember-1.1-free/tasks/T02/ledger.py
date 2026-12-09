class Ledger:
    def __init__(self):
        self.balances = {}
        # event_id -> a copy of the full event as first successfully applied.
        self._seen_events = {}

    def balance(self, invoice_id):
        return self.balances.get(invoice_id, 0)

    @staticmethod
    def _validate(event):
        if not isinstance(event, dict):
            raise ValueError("event must be a dict")
        for field in ("event_id", "invoice_id", "kind", "cents"):
            if field not in event:
                raise ValueError(f"event is missing {field!r}")
        event_id = event["event_id"]
        invoice_id = event["invoice_id"]
        kind = event["kind"]
        cents = event["cents"]
        if not isinstance(event_id, str) or not event_id:
            raise ValueError("event_id must be a nonempty string")
        if not isinstance(invoice_id, str) or not invoice_id:
            raise ValueError("invoice_id must be a nonempty string")
        if kind not in ("charge", "refund"):
            raise ValueError("kind must be 'charge' or 'refund'")
        # bool is a subclass of int but is not an integer for this contract.
        if isinstance(cents, bool) or not isinstance(cents, int):
            raise ValueError("cents must be a positive integer")
        if cents <= 0:
            raise ValueError("cents must be a positive integer")

    def apply(self, event):
        # Validate first: invalid events raise ValueError without changing
        # any balance or the event registry. This also ensures unhashable /
        # wrongly typed ids never reach a dict lookup.
        self._validate(event)

        event_id = event["event_id"]
        invoice_id = event["invoice_id"]

        previous = self._seen_events.get(event_id)
        if previous is not None:
            if previous != event:
                raise ValueError(
                    f"event_id {event_id!r} was already used with different contents"
                )
            # Identical replay: change nothing, return the current balance.
            return self.balance(invoice_id)

        current = self.balance(invoice_id)
        if event["kind"] == "refund" and event["cents"] > current:
            raise ValueError("refund exceeds the invoice's charged, unrefunded balance")

        delta = event["cents"] if event["kind"] == "charge" else -event["cents"]
        self.balances[invoice_id] = current + delta
        # Register only after every check above has passed. Store a copy so
        # later caller mutation of the event dict cannot rewrite history.
        self._seen_events[event_id] = dict(event)
        return self.balances[invoice_id]
