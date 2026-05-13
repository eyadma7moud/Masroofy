from rest_framework import serializers
from .models import User, Budget, Expense


class RegisterSerializer(serializers.ModelSerializer):
    pin = serializers.CharField(write_only=True, min_length=4, max_length=4)

    class Meta:
        model = User
        fields = ['username', 'name', 'pin']

    def create(self, validated_data):
        return User.objects.create_user(
            username=validated_data['username'],
            name=validated_data['name'],
            pin=validated_data['pin'],
        )


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    pin = serializers.CharField(write_only=True)


class BudgetSerializer(serializers.ModelSerializer):
    class Meta:
        model = Budget
        fields = ['total_amount', 'start_date', 'end_date', 'strategy']


class ExpenseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Expense
        fields = ['id', 'amount', 'category', 'date', 'note', 'created_at']
        read_only_fields = ['id', 'created_at']