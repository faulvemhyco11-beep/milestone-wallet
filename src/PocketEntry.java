import java.time.LocalDate;

/** One line in a pocket's history: allocate, return, transfer_in, transfer_out, or spend. */
public class PocketEntry {
    private static int counter = 0;
    private final int id;
    private final String kind, note;
    private final double amount;
    private final LocalDate date;
    private int linkId;       // same number on both sides of a transfer, otherwise 0
    private boolean undone;

    public PocketEntry(String kind, double amount, String note, int linkId) {
        this(++counter, kind, amount, LocalDate.now(), note, linkId, false);
    }

    public PocketEntry(int id, String kind, double amount, LocalDate date, String note, int linkId, boolean undone) {
        this.id = id;
        counter = Math.max(counter, id);
        this.kind = kind;
        this.amount = amount;
        this.date = date;
        this.note = note == null ? "" : note.trim().replace("|", " ").replace("\n", " ");
        this.linkId = linkId;
        this.undone = undone;
    }

    /** Plus when money comes into the pocket, minus when it leaves. */
    public double signed() {
        return switch (kind) {
            case "allocate", "transfer_in", "deposit" -> amount;
            default -> -amount;
        };
    }

    public int getId() { return id; }
    public String getKind() { return kind; }
    public double getAmount() { return amount; }
    public LocalDate getDate() { return date; }
    public String getNote() { return note; }
    public int getLinkId() { return linkId; }
    public void setLinkId(int linkId) { this.linkId = linkId; }
    public boolean isUndone() { return undone; }
    public void setUndone(boolean undone) { this.undone = undone; }

    public String toJson(boolean canUndo) {
        return "{\"id\":" + id + ",\"kind\":\"" + kind + "\",\"amount\":" + amount + ",\"date\":\"" + date
            + "\",\"note\":\"" + Transaction.esc(note) + "\",\"undone\":" + undone + ",\"canUndo\":" + canUndo + "}";
    }
}
