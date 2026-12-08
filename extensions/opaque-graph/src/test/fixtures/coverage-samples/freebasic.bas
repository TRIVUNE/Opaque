Function Mix(Input As Double, Gain As Double) As Double
    Dim Sum As Double = 0
    Dim I As Integer
    For I = 0 To 3
        Sum = Sum + Input(I) * Gain
    Next
    If Sum > 1 Then
        Return Clamp(Sum)
    End If
    Dim Y As Double = Sum / 2
    Return Y
End Function
