/** Demo account used by the login screen (encapsulation). */
public class User {
    private final String username, password, displayName;

    public User(String username, String password, String displayName) {
        this.username = username;
        this.password = password;
        this.displayName = displayName;
    }

    public boolean matches(String u, String p) { return username.equals(u) && password.equals(p); }
    public String getDisplayName() { return displayName; }
}
