"""The invoice service: totals and a printable invoice for the lines it is sent.

POST /invoices takes JSON and GET /health answers {"status": "ok"}.
"""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from render import render_invoice
from totals import compute_totals

MAX_BODY_BYTES = 10 * 1024 * 1024


class BadRequest(Exception):
    pass


def whole(value, name):
    # bool is a kind of int in Python, and is not a number here.
    if type(value) is not int:
        raise BadRequest(f"{name} must be a whole number")
    return value


def text(value, name):
    if not isinstance(value, str):
        raise BadRequest(f"{name} must be text")
    return value


def flag(value, name):
    if type(value) is not bool:
        raise BadRequest(f"{name} must be true or false")
    return value


def read_invoice(body):
    """Checks the posted JSON and returns it with the optional parts filled in."""
    try:
        data = json.loads(body)
    except ValueError as error:
        raise BadRequest("The body is not valid JSON") from error
    if not isinstance(data, dict) or not isinstance(data.get("lines"), list):
        raise BadRequest("The body must be an object with a list of lines")
    lines = []
    for line in data["lines"]:
        if not isinstance(line, dict):
            raise BadRequest("Each line must be an object")
        agreed = flag(line.get("agreed_price", False), "agreed_price")
        normal = line.get("normal_price_cents")
        if normal is not None:
            normal = whole(normal, "normal_price_cents")
            if normal < 0:
                raise BadRequest("normal_price_cents must be zero or more")
        if agreed and normal is None:
            raise BadRequest("An agreed price needs normal_price_cents")
        before = whole(line.get("before", 0), "before")
        if before < 0:
            raise BadRequest("before must be zero or more")
        lines.append(
            {
                "description": text(line.get("description", ""), "description"),
                "quantity": whole(line.get("quantity"), "quantity"),
                "unit_price_cents": whole(line.get("unit_price_cents"), "unit_price_cents"),
                "tax_rate": whole(line.get("tax_rate"), "tax_rate"),
                "agreed_price": agreed,
                "normal_price_cents": normal,
                "before": before,
            }
        )
    customer = data.get("customer", [])
    if not isinstance(customer, list):
        raise BadRequest("customer must be a list of address lines")
    return {
        "title": text(data.get("title", ""), "title"),
        "number": text(data.get("number", ""), "number"),
        "issued_on": text(data.get("issued_on", ""), "issued_on"),
        "show_shipping": flag(data.get("show_shipping", True), "show_shipping"),
        "customer": [text(part, "customer") for part in customer],
        "lines": lines,
        "shipping_cents": whole(data.get("shipping_cents"), "shipping_cents"),
    }


class Handler(BaseHTTPRequestHandler):
    # A sender that stops half way does not hold its thread for ever.
    timeout = 10

    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def error(self, status, code, message):
        self.reply(status, {"error": {"code": code, "message": message}})

    def do_GET(self):
        if self.path == "/health":
            self.reply(200, {"status": "ok"})
        else:
            self.error(404, "not_found", "Not found")

    def do_POST(self):
        if self.path != "/invoices":
            self.error(404, "not_found", "Not found")
            return
        length = self.headers.get("Content-Length", "")
        if not length.isdigit() or int(length) > MAX_BODY_BYTES:
            self.error(400, "invalid_input", "The body needs a length of at most 10 MB")
            return
        try:
            invoice = read_invoice(self.rfile.read(int(length)))
        except BadRequest as error:
            self.error(400, "invalid_input", str(error))
            return
        totals = compute_totals(invoice["lines"], invoice["shipping_cents"])
        self.reply(200, {**totals, "html": render_invoice(invoice, totals)})

    def log_message(self, format, *args):
        pass


class Server(ThreadingHTTPServer):
    # The default of 5 waiting connections is too few for requests that arrive together.
    request_queue_size = 64


def create_server(port):
    return Server(("127.0.0.1", port), Handler)


def main():
    server = create_server(int(os.environ.get("INVOICE_PORT") or 3100))
    print(f"Invoice service on http://127.0.0.1:{server.server_address[1]}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
