from django.db import models
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager


class UserManager(BaseUserManager):
    def create_user(self, username, name, pin):
        user = self.model(username=username, name=name)
        user.set_password(pin)
        user.save(using=self._db)
        return user


class User(AbstractBaseUser):
    username = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=100)

    USERNAME_FIELD = 'username'
    REQUIRED_FIELDS = ['name']

    objects = UserManager()

    def __str__(self):
        return self.username


class Budget(models.Model):
    STRATEGY_CHOICES = [('simple', 'Simple'), ('weighted', 'Weighted')]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='budget')
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    start_date = models.DateField()
    end_date = models.DateField()
    strategy = models.CharField(max_length=20, choices=STRATEGY_CHOICES, default='simple')

    def __str__(self):
        return f"{self.user.username} - {self.total_amount}"


class Expense(models.Model):
    CATEGORY_CHOICES = [
        ('Food', 'Food'), ('Transport', 'Transport'), ('Shopping', 'Shopping'),
        ('Entertainment', 'Entertainment'), ('Health', 'Health'),
        ('Bills', 'Bills'), ('Education', 'Education'), ('Other', 'Other'),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='expenses')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    category = models.CharField(max_length=50, choices=CATEGORY_CHOICES, default="Other")
    date = models.DateField()
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-date', '-created_at']

    def __str__(self):
        return f"{self.user.username} - {self.category} - {self.amount}"