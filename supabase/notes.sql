-- Run in the Supabase SQL Editor.
-- First replace both YOUR-USER-UID with your UID (Authentication -> Users).

create table if not exists public.notes (
  id bigint generated always as identity primary key,
  category text not null,
  title text not null,
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.notes enable row level security;

grant select on public.notes to anon, authenticated;
grant insert, update, delete on public.notes to authenticated;

drop policy if exists "anyone can read" on public.notes;
create policy "anyone can read" on public.notes
  for select using (true);

drop policy if exists "only me can write" on public.notes;
create policy "only me can write" on public.notes
  for all to authenticated
  using (auth.uid() = '913b0928-a7f9-4acb-88dc-f8f9dedac617')
  with check (auth.uid() = '913b0928-a7f9-4acb-88dc-f8f9dedac617');

-- Your existing notes. Skipped if the table already has rows.
insert into public.notes (category, title, content)
select * from (values
($note$Java$note$, $note$SOLID Design Principles 🚀$note$, $note$SOLID is a set of five design principles that help developers write maintainable, scalable, and flexible object-oriented software. These principles were introduced by Robert C. Martin (Uncle Bob).

### 1. Single Responsibility Principle (SRP)

A class should have only one reason to change.
Each class should have only one job or responsibility.

✅ Example (Following SRP):

```java
// Class responsible only for user data
class User {
	private String name;
	private String email;

	public User(String name, String email) {
		this.name = name;
		this.email = email;
	}

	public String getEmail() { return email; }
}

// Class responsible only for sending emails
class EmailService {
	public void sendEmail(String email, String message) {
		System.out.println("Sending email to: " + email);
	}
}

// Usage:
User user = new User("Alice", "alice@example.com");
EmailService emailService = new EmailService();
emailService.sendEmail(user.getEmail(), "Welcome to SOLID principles!");

❌ Bad Example: If we put both user management and email sending inside one class, it violates SRP.
🔹 Why? If email logic changes, the User class will also need modification, which is not its responsibility.
```

### 2. Open/Closed Principle (OCP)

Software entities (classes, methods) should be open for extension but closed for modification.
Meaning: Extend behavior without modifying existing code.

✅ Example (Following OCP):

```java
// Base class (Closed for modification)
abstract class Shape {
	abstract double calculateArea();
}

// Extended classes (Open for extension)
class Circle extends Shape {
	private double radius;
	public Circle(double radius) { this.radius = radius; }
	public double calculateArea() { return Math.PI * radius * radius; }
}

class Rectangle extends Shape {
	private double width, height;
	public Rectangle(double width, double height) {
		this.width = width; this.height = height;
	}
	public double calculateArea() { return width * height; }
}

// Usage:
Shape circle = new Circle(5);
Shape rectangle = new Rectangle(4, 6);

System.out.println(circle.calculateArea());  // No need to modify existing code
System.out.println(rectangle.calculateArea());
❌ Bad Example: If we modify an existing Shape class every time a new shape is added, it violates OCP.
🔹 Why? Extending functionality through inheritance allows adding new shapes without modifying existing classes.
```

### 3. Liskov Substitution Principle (LSP)

A subclass should be able to replace its superclass without affecting the program’s correctness.
Meaning: Child classes should not break parent class behavior.

✅ Example (Following LSP):

```java
class Bird {
	public void fly() { System.out.println("Flying..."); }
}

class Sparrow extends Bird {} // Sparrow can fly, no issue

// Wrong subclass violating LSP
class Penguin extends Bird {
	public void fly() { throw new UnsupportedOperationException("Penguins can't fly!"); }
}

// Usage:
Bird sparrow = new Sparrow();
sparrow.fly(); // Works fine

Bird penguin = new Penguin();
penguin.fly(); // Breaks LSP (throws exception!)
❌ Bad Example: The Penguin class violates LSP because it breaks the expected behavior of a Bird, which should be able to fly.
🔹 Why? A subclass must behave like its parent class without introducing unexpected behavior.
✔ Fix: Instead of making Bird assume all birds fly, we can introduce a CanFly interface.

interface CanFly {
	void fly();
}

class Sparrow implements CanFly {
	public void fly() { System.out.println("Sparrow flying"); }
}

class Penguin {} // No flying capability
Now, Penguin is not forced to implement fly().
```

### 4. Interface Segregation Principle (ISP)

Clients should not be forced to depend on interfaces they do not use.
Meaning: Avoid large, bloated interfaces—split them into smaller, specific ones.

✅ Example (Following ISP):

```java
interface Workable {
	void work();
}

interface Eatable {
	void eat();
}

class HumanWorker implements Workable, Eatable {
	public void work() { System.out.println("Working..."); }
	public void eat() { System.out.println("Eating..."); }
}

class RobotWorker implements Workable {
	public void work() { System.out.println("Robot working..."); }
}

// Usage:
Workable worker = new HumanWorker();
worker.work();

❌ Bad Example: If we have one large interface:
interface Worker {
	void work();
	void eat();  // Not applicable to robots
}
🔹 Why? A RobotWorker should not be forced to implement eat(), as it does not need food.
✔ Fix: Split into separate interfaces so that classes only implement what they need.
```

### 5. Dependency Inversion Principle (DIP)

High-level modules should not depend on low-level modules. Both should depend on abstractions.
Meaning: Use interfaces/abstractions instead of concrete implementations.

✅ Example (Following DIP)

```java
// High-level module
class PaymentService {
	private PaymentProcessor processor;

	public PaymentService(PaymentProcessor processor) {
		this.processor = processor;
	}

	public void processPayment(int amount) {
		processor.pay(amount);
	}
}

// Abstraction (Interface)
interface PaymentProcessor {
	void pay(int amount);
}

// Low-level modules
class CreditCardPayment implements PaymentProcessor {
	public void pay(int amount) { System.out.println("Paid $" + amount + " via Credit Card"); }
}

class PayPalPayment implements PaymentProcessor {
	public void pay(int amount) { System.out.println("Paid $" + amount + " via PayPal"); }
}

// Usage:
PaymentProcessor payment = new CreditCardPayment();
PaymentService service = new PaymentService(payment);
service.processPayment(100);

❌ Bad Example:
class PaymentService {
	private CreditCardPayment processor = new CreditCardPayment();
	public void processPayment(int amount) { processor.pay(amount); }
}
🔹 Why? Now, PaymentService directly depends on CreditCardPayment. If we need to switch to PayPalPayment, we must modify PaymentService—which violates DIP.
✔ Fix: Use an interface (PaymentProcessor) so that the high-level class is independent of specific payment methods.
```$note$),
($note$Java$note$, $note$Garbage Collector 🚀$note$, $note$```java
Employee emp1 = new Employee(); // Object A is created, emp1 → A
Employee emp2 = new Employee(); // Object B is created, emp2 → B
emp1 = emp2;                    // emp1 now → B (not A anymore)
emp2 = null;                    // emp2 → null, but emp1 still → B

What’s happening in memory:
Variable	Before line 3	After line 3	After line 4
emp1		→ Object A	→ Object B	→ Object B
emp2		→ Object B	→ Object B	→ null

When you write emp1 = emp2;, you are reassigning emp1 to point to the same object that emp2 points to (Object B). After that:

Object A is no longer pointed to by any variable

emp1 now points to Object B

So Object A is unreachable → eligible for GC

emp1 is still valid, pointing to Object B.
```$note$),
($note$PHP$note$, $note$PHP basics$note$, $note$- Superglobals: $_GET, $_POST, $_SESSION
- PDO for secure database connections
- Include vs require$note$),
($note$LeetCode$note$, $note$Group Anagrams 🚀$note$, $note$Given an array of strings strs, group the anagrams together. You can return the answer in any order.

Example 1:

Input: strs = ["eat","tea","tan","ate","nat","bat"]

Output: [["bat"],["nat","tan"],["ate","eat","tea"]]

Explanation:

There is no string in strs that can be rearranged to form "bat".
The strings "nat" and "tan" are anagrams as they can be rearranged to form each other.
The strings "ate", "eat", and "tea" are anagrams as they can be rearranged to form each other.

Example 2:

Input: strs = [""]

Output: [[""]]

Example 3:

Input: strs = ["a"]

Output: [["a"]]

Solution:

Simply, if we can sort each character of each string, we can group them.

```java
"eat"   →   "aet"
"tea"   →   "aet"
"tan"   →   "ant"
"ate"   →   "aet"
"nat"   →   "ant"
"bat"   →   "abt"

"aet": ["eat", "tea", "ate"] 
"ant": ["tan", "nat"]
"bat": ["abt"]
```

We can create 3 groups with "aet", "ant" and "abt".

```java
class Solution {
    public List<List<String>> groupAnagrams(String[] strs) {
		Map<String, List<String>> ans = new HashMap<>();


    for (String s : strs) {
        char[] chars = s.toCharArray();
        Arrays.sort(chars);
        String key = new String(chars);
        if (!ans.containsKey(key)) {
            ans.put(key, new ArrayList<>());
        }
        ans.get(key).add(s);
    }

    return new ArrayList<>(ans.values());
    }
}
```$note$)
) as seed(category, title, content)
where not exists (select 1 from public.notes);
