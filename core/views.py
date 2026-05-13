from django.contrib.auth import authenticate
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework.authtoken.models import Token

from .models import Budget, Expense
from .serializers import RegisterSerializer, LoginSerializer, BudgetSerializer, ExpenseSerializer


@api_view(['POST'])
@permission_classes([AllowAny])
def register(request):
    serializer = RegisterSerializer(data=request.data)
    if serializer.is_valid():
        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)
        return Response({'token': token.key, 'name': user.name, 'username': user.username}, status=201)
    return Response(serializer.errors, status=400)


@api_view(['POST'])
@permission_classes([AllowAny])
def login(request):
    serializer = LoginSerializer(data=request.data)
    if serializer.is_valid():
        user = authenticate(username=serializer.validated_data['username'],
                            password=serializer.validated_data['pin'])
        if user:
            token, _ = Token.objects.get_or_create(user=user)
            has_budget = hasattr(user, 'budget')
            return Response({
                'token': token.key,
                'name': user.name,
                'username': user.username,
                'has_budget': has_budget,
            })
        return Response({'error': 'Invalid username or PIN'}, status=400)
    return Response(serializer.errors, status=400)


@api_view(['POST', 'GET', 'DELETE'])
@permission_classes([IsAuthenticated])
def budget(request):
    if request.method == 'GET':
        if not hasattr(request.user, 'budget'):
            return Response({'error': 'No budget set'}, status=404)
        return Response(BudgetSerializer(request.user.budget).data)

    if request.method == 'POST':
        if hasattr(request.user, 'budget'):
            request.user.budget.delete()
        serializer = BudgetSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(user=request.user)
            return Response(serializer.data, status=201)
        return Response(serializer.errors, status=400)

    if request.method == 'DELETE':
        if hasattr(request.user, 'budget'):
            request.user.budget.delete()
            request.user.expenses.all().delete()
            return Response(status=204)
        return Response({'error': 'No budget to delete'}, status=404)


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def expenses(request):
    if request.method == 'GET':
        category = request.query_params.get('category')
        qs = request.user.expenses.all()
        if category and category != 'all':
            qs = qs.filter(category=category)
        return Response(ExpenseSerializer(qs, many=True).data)

    if request.method == 'POST':
        serializer = ExpenseSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(user=request.user)
            return Response(serializer.data, status=201)
        return Response(serializer.errors, status=400)


@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def expense_detail(request, pk):
    try:
        expense = request.user.expenses.get(pk=pk)
        expense.delete()
        return Response(status=204)
    except Expense.DoesNotExist:
        return Response({'error': 'Not found'}, status=404)