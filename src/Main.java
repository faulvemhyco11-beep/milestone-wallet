import com.sun.net.httpserver.*;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.time.LocalDate;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;

public class Main {
    static final Wallet wallet = new Wallet(Path.of("data.csv"));
    static final User DEMO = new User("demo", "milestone123", "Demo User");

    public static void main(String[] args) throws Exception {
        int port = 8080;
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        server.createContext("/api", Main::api);
        server.createContext("/", Main::files);
        server.start();
        System.out.println("Milestone Wallet is running at http://localhost:" + port);
    }

    static void send(HttpExchange x, int code, String type, byte[] body) throws IOException {
        x.getResponseHeaders().set("Content-Type", type);
        x.sendResponseHeaders(code, body.length);
        try (OutputStream o = x.getResponseBody()) { o.write(body); }
    }

    static Map<String, String> form(String s) {
        Map<String, String> m = new HashMap<>();
        if (s == null || s.isEmpty()) return m;
        for (String p : s.split("&")) {
            String[] kv = p.split("=", 2);
            m.put(URLDecoder.decode(kv[0], UTF_8), kv.length > 1 ? URLDecoder.decode(kv[1], UTF_8) : "");
        }
        return m;
    }

    static void api(HttpExchange x) throws IOException {
        try {
            String method = x.getRequestMethod(), path = x.getRequestURI().getPath();
            Map<String, String> f = form(method.equals("POST")
                ? new String(x.getRequestBody().readAllBytes(), UTF_8) : x.getRequestURI().getRawQuery());
            if (method.equals("POST") && path.equals("/api/login")) {
                if (!DEMO.matches(f.get("username"), f.get("password")))
                    throw new IllegalArgumentException("Wrong username or password");
                send(x, 200, "application/json", ("{\"name\":\"" + DEMO.getDisplayName() + "\"}").getBytes(UTF_8));
                return;
            }
            if (method.equals("POST") && path.equals("/api/transactions")) {
                double amount = Double.parseDouble(f.get("amount"));
                if (amount <= 0) throw new IllegalArgumentException("Amount must be more than 0");
                String cat = f.getOrDefault("category", "Other"), note = f.getOrDefault("note", "");
                Transaction t = f.get("type").equals("income")
                    ? new Income(amount, cat, note, LocalDate.now())
                    : new Expense(amount, cat, note, LocalDate.now());
                String ev = f.getOrDefault("eventId", "");
                if (!ev.isEmpty()) t.setEventId(Integer.parseInt(ev));
                wallet.add(t);
            } else if (method.equals("POST") && path.equals("/api/events")) {
                wallet.addEvent(new Event(f.get("name"), f.get("type"),
                    Double.parseDouble(f.get("target")), LocalDate.parse(f.get("date"))));
            } else if (method.equals("POST") && path.startsWith("/api/pocket/")) {
                String act = path.substring("/api/pocket/".length());
                int id = Integer.parseInt(f.getOrDefault("id", f.getOrDefault("from", "0")));
                switch (act) {
                    case "undo" -> wallet.undo(id);
                    case "allocate" -> wallet.allocate(id, Double.parseDouble(f.get("amount")));
                    case "return" -> wallet.giveBack(id, Double.parseDouble(f.get("amount")));
                    case "transfer" -> wallet.transfer(id, Integer.parseInt(f.get("to")), Double.parseDouble(f.get("amount")));
                    case "spend" -> wallet.spend(id, Double.parseDouble(f.get("amount")),
                        f.getOrDefault("category", "Other"), f.getOrDefault("note", ""));
                    default -> throw new IllegalArgumentException("Unknown action");
                }
            } else if (method.equals("DELETE") && path.equals("/api/events")) {
                wallet.removeEvent(Integer.parseInt(f.get("id")));
            } else if (path.startsWith("/api/plans")) {
                String act = path.substring("/api/plans".length());
                if (method.equals("DELETE")) {
                    if (act.equals("/item")) wallet.removePlanItem(Integer.parseInt(f.get("planId")), Integer.parseInt(f.get("id")));
                    else wallet.removePlan(Integer.parseInt(f.get("id")));
                } else switch (act) {
                    case "" -> wallet.addPlan(new Plan(f.get("name"), LocalDate.parse(f.get("start")),
                        LocalDate.parse(f.get("end")), Double.parseDouble(f.get("target"))));
                    case "/item" -> wallet.addPlanItem(Integer.parseInt(f.get("planId")), new PlanItem(f.get("name"),
                        f.get("type"), LocalDate.parse(f.get("date")), Double.parseDouble(f.get("amount"))));
                    case "/deposit" -> wallet.deposit(Integer.parseInt(f.get("id")), Double.parseDouble(f.get("amount")));
                    case "/withdraw" -> wallet.withdraw(Integer.parseInt(f.get("id")), Integer.parseInt(f.get("item")),
                        Double.parseDouble(f.get("amount")), f.getOrDefault("category", "Other"));
                    case "/undo" -> wallet.undoPlan(Integer.parseInt(f.get("id")));
                    default -> throw new IllegalArgumentException("Unknown action");
                }
            } else if (method.equals("POST") && path.equals("/api/transactions/edit")) {
                wallet.edit(Integer.parseInt(f.get("id")), Double.parseDouble(f.get("amount")),
                    f.getOrDefault("category", ""), f.getOrDefault("note", ""));
            } else if (method.equals("POST") && path.equals("/api/budget")) {
                wallet.setBudget(Double.parseDouble(f.get("amount")));
            } else if (method.equals("DELETE") && path.equals("/api/transactions")) {
                wallet.remove(Integer.parseInt(f.get("id")));
            }
            send(x, 200, "application/json", wallet.toJson().getBytes(UTF_8));
        } catch (Exception e) {
            String msg = Transaction.esc(String.valueOf(e.getMessage()));
            send(x, 400, "application/json", ("{\"error\":\"" + msg + "\"}").getBytes(UTF_8));
        }
    }

    static void files(HttpExchange x) throws IOException {
        String p = x.getRequestURI().getPath();
        if (p.equals("/")) p = "/index.html";
        Path root = Path.of("public").toAbsolutePath().normalize();
        Path f = root.resolve(p.substring(1)).normalize();
        if (!f.startsWith(root) || !Files.isRegularFile(f)) { send(x, 404, "text/plain", "Not found".getBytes()); return; }
        String n = f.toString();
        String type = n.endsWith(".css") ? "text/css" : n.endsWith(".js") ? "text/javascript" : "text/html";
        send(x, 200, type + "; charset=utf-8", Files.readAllBytes(f));
    }
}
