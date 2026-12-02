import java.time.LocalDate;

public class Income extends Transaction {
    public Income(double amount, String category, String note, LocalDate date) {
        super(amount, category, note, date);
    }
    @Override public String getType() { return "income"; }
}
