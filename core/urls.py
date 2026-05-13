from django.urls import path
from . import views

urlpatterns = [
    path('register/', views.register),
    path('login/', views.login),
    path('budget/', views.budget),
    path('expenses/', views.expenses),
    path('expenses/<int:pk>/', views.expense_detail),
]