from django.contrib import admin
from .models import Expense

class ExpenseAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'amount', 'created_at')
    list_filter = ('created_at',)
    search_fields = ('title',)

admin.site.register(Expense)
# Register your models here.
